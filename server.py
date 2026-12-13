"""Local web server, smart Independent AI brain, and API proxy for SEATRON."""

from __future__ import annotations

import ast
import json
import math
import mimetypes
import operator
import os
import re
import socket
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
CONFIG_FILE = BASE_DIR / ".nova_config.json"
DEFAULT_PORT = int(os.environ.get("PORT") or os.environ.get("NOVA_PORT") or "8765")
DEFAULT_HOST = os.environ.get("NOVA_HOST") or "0.0.0.0"
ENV_KEY_MAP = {
    "geminiKey": "GEMINI_API_KEY",
    "groqKey": "GROQ_API_KEY",
    "openaiKey": "OPENAI_API_KEY",
    "elevenLabsKey": "ELEVENLABS_API_KEY",
    "customKey": "CUSTOM_AI_API_KEY",
}
DEFAULT_ELEVENLABS_VOICE_ID = "2gPFXx8pN3Avh27Dw5Ma"
FALLBACK_VILLAIN_VOICE_ID = "N2lVS1w4EtoT3dr4eOWO"  # Callum - Husky Trickster (premade)


def load_local_config() -> dict[str, Any]:
    """Load saved local configuration if present."""
    if not CONFIG_FILE.exists():
        return {}
    try:
        return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_local_config(data: dict[str, Any]) -> None:
    """Persist configuration locally."""
    CONFIG_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _curl_request(
    url: str,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    body_bytes: bytes | None = None,
    timeout: int = 120,
) -> tuple[int, bytes]:
    """Use Windows curl.exe (Schannel TLS) as a reliable HTTPS transport."""
    cmd = [
        "curl.exe",
        "-sS",
        "-L",
        "--max-time",
        str(timeout),
        "-X",
        method,
        "-w",
        "\n__NOVA_STATUS__:%{http_code}",
        url,
    ]
    if headers:
        for k, v in headers.items():
            cmd.extend(["-H", f"{k}: {v}"])

    proc = subprocess.run(
        cmd,
        input=body_bytes,
        capture_output=True,
        timeout=timeout + 5,
    )
    raw = proc.stdout
    marker = b"\n__NOVA_STATUS__:"
    idx = raw.rfind(marker)
    if idx != -1:
        payload = raw[:idx]
        code_str = raw[idx + len(marker) :].decode("ascii", errors="ignore").strip()
        status = int(code_str) if code_str.isdigit() else 502
        return status, payload

    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip() or "curl request failed"
        return 502, err.encode("utf-8")
    return 200, raw


def http_raw_request(
    url: str,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    body_bytes: bytes | None = None,
    timeout: int = 120,
) -> tuple[int, bytes]:
    """Perform an HTTP request returning (status_code, raw_bytes)."""
    req_headers = {"User-Agent": "SEATRON-AI/1.0"}
    if headers:
        req_headers.update(headers)

    req = urllib.request.Request(url, data=body_bytes, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as err:
        return err.code, err.read()
    except urllib.error.URLError as err:
        if os.name == "nt":
            return _curl_request(url, method=method, headers=req_headers, body_bytes=body_bytes, timeout=timeout)
        return 502, f"Network error: {err.reason}".encode("utf-8")


def http_json_request(
    url: str,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    payload: dict[str, Any] | None = None,
    timeout: int = 120,
) -> tuple[int, dict[str, Any]]:
    """Perform an HTTP request expecting JSON back."""
    req_headers = {"Accept": "application/json"}
    if headers:
        req_headers.update(headers)

    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json")

    status, raw_bytes = http_raw_request(url, method=method, headers=req_headers, body_bytes=data, timeout=timeout)
    raw = raw_bytes.decode("utf-8", errors="replace")
    try:
        return status, json.loads(raw) if raw else {}
    except Exception:
        return status, {"error": raw or f"HTTP {status}"}


# ---------------- Safe Math & Unit Solver ----------------

_SAFE_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}
_SAFE_FUNCS = {
    "sqrt": math.sqrt,
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
    "log": math.log10,
    "ln": math.log,
    "abs": abs,
    "round": round,
    "pi": math.pi,
    "e": math.e,
}


def _eval_ast(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _eval_ast(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return float(node.value)
    if isinstance(node, ast.Name) and node.id in _SAFE_FUNCS and isinstance(_SAFE_FUNCS[node.id], float):
        return _SAFE_FUNCS[node.id]
    if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_OPS:
        left = _eval_ast(node.left)
        right = _eval_ast(node.right)
        if isinstance(node.op, ast.Pow) and abs(right) > 1000:
            raise ValueError("Exponent too large")
        return float(_SAFE_OPS[type(node.op)](left, right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _SAFE_OPS:
        return float(_SAFE_OPS[type(node.op)](_eval_ast(node.operand)))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _SAFE_FUNCS:
        fn = _SAFE_FUNCS[node.func.id]
        if callable(fn) and len(node.args) == 1:
            return float(fn(_eval_ast(node.args[0])))
    raise ValueError("Unsupported math expression")


def try_solve_math(prompt: str) -> str | None:
    """Detect and solve pure arithmetic, percentages, and common unit conversions."""
    low = prompt.strip().lower()

    # Percentage: "what is 15% of 240"
    pct_match = re.search(r"(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)", low)
    if pct_match:
        pct = float(pct_match.group(1))
        base = float(pct_match.group(2))
        val = (pct / 100.0) * base
        pretty = int(val) if val.is_integer() else round(val, 6)
        return f"**{pct:g}% of {base:g}** = **{pretty}**\n\nCalculation: `({pct:g} / 100) × {base:g} = {pretty}`."

    # Unit conversions
    conv_match = re.search(
        r"(-?\d+(?:\.\d+)?)\s*(km|kilometers?|miles?|mi|kg|kilograms?|lbs?|pounds?|c|celsius|f|fahrenheit|cm|inches?|in|meters?|m|ft|feet)\s+(?:to|in|into)\s+(km|kilometers?|miles?|mi|kg|kilograms?|lbs?|pounds?|c|celsius|f|fahrenheit|cm|inches?|in|meters?|m|ft|feet)\b",
        low,
    )
    if conv_match:
        val = float(conv_match.group(1))
        u1, u2 = conv_match.group(2), conv_match.group(3)
        norm = lambda u: (
            "km" if u.startswith("km") or u.startswith("kilo") and "meter" in u else
            "mi" if u in ("mi", "mile", "miles") else
            "kg" if u in ("kg", "kilogram", "kilograms") else
            "lb" if u in ("lb", "lbs", "pound", "pounds") else
            "c" if u in ("c", "celsius") else
            "f" if u in ("f", "fahrenheit") else
            "cm" if u == "cm" else
            "in" if u in ("in", "inch", "inches") else
            "m" if u in ("m", "meter", "meters") else
            "ft" if u in ("ft", "feet") else u
        )
        a, b = norm(u1), norm(u2)
        res = None
        if (a, b) == ("km", "mi"): res = val * 0.621371
        elif (a, b) == ("mi", "km"): res = val / 0.621371
        elif (a, b) == ("kg", "lb"): res = val * 2.20462
        elif (a, b) == ("lb", "kg"): res = val / 2.20462
        elif (a, b) == ("c", "f"): res = val * 9 / 5 + 32
        elif (a, b) == ("f", "c"): res = (val - 32) * 5 / 9
        elif (a, b) == ("cm", "in"): res = val / 2.54
        elif (a, b) == ("in", "cm"): res = val * 2.54
        elif (a, b) == ("m", "ft"): res = val * 3.28084
        elif (a, b) == ("ft", "m"): res = val / 3.28084
        if res is not None:
            return f"**{val:g} {a.upper()}** = **{round(res, 4):g} {b.upper()}**"

    # Explicit math expressions only (must contain an operator or math function, not years/titles)
    expr_candidate = re.sub(
        r"^(what is|whats|what's|calculate|compute|solve|evaluate|equals?)\s+",
        "",
        low,
    ).strip(" ?!.")
    expr_candidate = expr_candidate.replace("^", "**").replace("×", "*").replace("÷", "/")
    expr_candidate = re.sub(r"\bplus\b", "+", expr_candidate)
    expr_candidate = re.sub(r"\bminus\b", "-", expr_candidate)
    expr_candidate = re.sub(r"\btimes\b|\bmultiplied by\b", "*", expr_candidate)
    expr_candidate = re.sub(r"\bdivided by\b", "/", expr_candidate)

    if re.fullmatch(r"[0-9\s\.\+\-\*\/\%\(\)a-z]+", expr_candidate) and any(
        op in expr_candidate for op in ("+", "-", "*", "/", "%", "sqrt(", "sin(", "cos(", "tan(", "log(", "ln(")
    ):
        try:
            tree = ast.parse(expr_candidate, mode="eval")
            ans = _eval_ast(tree)
            pretty = int(ans) if abs(ans - round(ans)) < 1e-9 else round(ans, 6)
            return f"**{pretty}**\n\nExpression: `{expr_candidate} = {pretty}`"
        except Exception:
            pass
    return None


# ---------------- Live Knowledge Gathering ----------------

def clean_topic_query(query: str) -> str:
    """Extract the clean core subject from a natural language prompt."""
    q = re.sub(r"\s+", " ", query).strip()
    q = re.sub(
        r"^(hey\s+seatron|seatron|hi|hello|please|can you|could you|tell me|explain|describe|define|search google for|search for|what is|what are|who is|who was|how does|how do|why is|why does|latest news on|news about)\s+",
        "",
        q,
        flags=re.IGNORECASE,
    )
    q = re.sub(
        r"^(a|an|the)\s+",
        "",
        q,
        flags=re.IGNORECASE,
    )
    return q.strip(" ?!.") or query.strip()


def fetch_google_and_wiki_knowledge(query: str, include_news: bool = True, topic_hint: str = "") -> dict[str, Any]:
    """Gather live knowledge from DuckDuckGo Instant Answer, Wikipedia, and Google News RSS."""
    search_term = clean_topic_query(query)
    if not search_term:
        return {"query": "", "wiki": None, "ddg": None, "googleNews": []}

    # Disambiguate common programming languages / tech terms
    tech_disambig = {
        "python": "Python (programming language)",
        "java": "Java (programming language)",
        "rust": "Rust (programming language)",
        "swift": "Swift (programming language)",
        "ruby": "Ruby (programming language)",
        "go": "Go (programming language)",
        "c": "C (programming language)",
    }
    low_term = search_term.lower()
    wiki_search_query = search_term
    if low_term in tech_disambig and (
        topic_hint == "tech"
        or re.search(r"\b(programming|code|language|javascript|typescript|c\+\+|html|css|sql|react|dev)\b", query.lower())
    ):
        wiki_search_query = tech_disambig[low_term]

    ddg_info = None
    ddg_url = (
        "https://api.duckduckgo.com/?q="
        + urllib.parse.quote(wiki_search_query)
        + "&format=json&no_html=1&skip_disambig=1"
    )
    d_st, d_resp = http_json_request(ddg_url, timeout=8)
    if d_st == 200 and isinstance(d_resp, dict):
        abstract = (d_resp.get("AbstractText") or "").strip()
        answer = (d_resp.get("Answer") or "").strip()
        if not abstract and not answer:
            for rt in (d_resp.get("RelatedTopics") or [])[:3]:
                if isinstance(rt, dict) and rt.get("Text"):
                    abstract = rt["Text"]
                    break
        if abstract or answer:
            ddg_info = {
                "heading": d_resp.get("Heading") or search_term,
                "text": abstract or answer,
                "url": d_resp.get("AbstractURL") or "",
                "source": d_resp.get("AbstractSource") or "Web Reference",
            }

    wiki_info = None
    wiki_search_url = (
        "https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=4&format=json&srsearch="
        + urllib.parse.quote(wiki_search_query)
    )
    st, w_resp = http_json_request(wiki_search_url, timeout=10)
    if st == 200:
        hits = (w_resp.get("query") or {}).get("search") or []
        chosen = next((h for h in hits if "disambiguation" not in (h.get("title") or "").lower()), hits[0] if hits else None)
        if chosen and chosen.get("title"):
            title = chosen["title"]
            sum_url = "https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(
                title.replace(" ", "_")
            )
            s_st, s_resp = http_json_request(sum_url, timeout=10)
            if s_st == 200 and s_resp.get("extract") and s_resp.get("type") != "disambiguation":
                wiki_info = {
                    "title": s_resp.get("title", title),
                    "description": s_resp.get("description", ""),
                    "extract": s_resp.get("extract", ""),
                    "url": (s_resp.get("content_urls") or {}).get("desktop", {}).get("page", ""),
                }

    gnews_items: list[dict[str, str]] = []
    if include_news:
        gnews_url = (
            "https://news.google.com/rss/search?q="
            + urllib.parse.quote(search_term)
            + "&hl=en-US&gl=US&ceid=US:en"
        )
        g_st, g_bytes = http_raw_request(gnews_url, timeout=10)
        if g_st == 200 and g_bytes:
            try:
                root = ET.fromstring(g_bytes)
                for item in root.findall("./channel/item")[:5]:
                    title = (item.findtext("title") or "").strip()
                    link = (item.findtext("link") or "").strip()
                    pub_date = (item.findtext("pubDate") or "").strip()
                    source_el = item.find("source")
                    source = (source_el.text or "").strip() if source_el is not None else "Google News"
                    if title:
                        gnews_items.append(
                            {"title": title, "link": link, "pubDate": pub_date, "source": source}
                        )
            except Exception:
                pass

    return {"query": search_term, "ddg": ddg_info, "wiki": wiki_info, "googleNews": gnews_items}


# ---------------- Intelligent Independent Brain ----------------

def try_coding_assistant(prompt: str) -> str | None:
    """Handle common programming/code generation requests cleanly."""
    low = prompt.lower()
    if not re.search(r"\b(code|python|javascript|js|html|css|sql|function|script|algorithm|program|react|api)\b", low):
        return None
    if re.search(r"\b(what is|who created|history of|vs\.?|versus|difference between|compare)\b", low):
        return None

    if "html" in low or "website" in low or "landing" in low or "button" in low or "timer" in low:
        return (
            "Here is a clean, interactive web snippet you can launch immediately with **▶ Run Preview**:\n\n"
            "```html\n"
            "<!DOCTYPE html>\n"
            "<html><head><style>\n"
            "  body{margin:0;height:100vh;display:grid;place-items:center;background:#050505;color:#fff;font-family:system-ui;}\n"
            "  .card{padding:24px 28px;border-radius:16px;background:rgba(18,18,18,.85);border:1px solid #ff6a00;box-shadow:0 0 28px rgba(255,106,0,.25);text-align:center;}\n"
            "  button{margin-top:12px;padding:10px 20px;border:none;border-radius:10px;background:linear-gradient(135deg,#ff5500,#ffa200);color:#000;font-weight:700;cursor:pointer;}\n"
            "</style></head><body>\n"
            "  <div class='card'>\n"
            "    <h2 style='color:#ff9d3b;margin:0 0 8px'>SEATRON Interactive App</h2>\n"
            "    <p id='msg'>Ready for action.</p>\n"
            "    <button onclick=\"document.getElementById('msg').textContent='Clicked at ' + new Date().toLocaleTimeString()\">Trigger Action</button>\n"
            "  </div>\n"
            "</body></html>\n"
            "```"
        )

    if "python" in low:
        if "sort" in low or "search" in low or "fibonacci" in low or "prime" in low:
            return (
                "Here is a clean, reusable Python implementation:\n\n"
                "```python\n"
                "def is_prime(n: int) -> bool:\n"
                "    if n < 2:\n"
                "        return False\n"
                "    for i in range(2, int(n ** 0.5) + 1):\n"
                "        if n % i == 0:\n"
                "            return False\n"
                "    return True\n\n"
                "def fibonacci(count: int) -> list[int]:\n"
                "    seq = [0, 1]\n"
                "    while len(seq) < count:\n"
                "        seq.append(seq[-1] + seq[-2])\n"
                "    return seq[:count]\n\n"
                "print('Fibonacci:', fibonacci(10))\n"
                "print('Primes up to 30:', [x for x in range(30) if is_prime(x)])\n"
                "```"
            )
        return (
            "Here is a clean Python template tailored to your request:\n\n"
            "```python\n"
            "def solve(items: list[str]) -> dict[str, int]:\n"
            "    \"\"\"Count normalized items cleanly.\"\"\"\n"
            "    counts: dict[str, int] = {}\n"
            "    for item in items:\n"
            "        key = item.strip().lower()\n"
            "        counts[key] = counts.get(key, 0) + 1\n"
            "    return counts\n\n"
            "if __name__ == '__main__':\n"
            "    sample = ['Alpha', 'beta', 'alpha', 'Gamma']\n"
            "    print(solve(sample))\n"
            "```\n\n"
            "Tell me the exact inputs and expected output if you want me to tailor it further."
        )

    if "javascript" in low or "js" in low:
        return (
            "Here is a clean modern JavaScript solution:\n\n"
            "```javascript\n"
            "async function fetchJson(url, options = {}) {\n"
            "  const response = await fetch(url, {\n"
            "    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },\n"
            "    ...options,\n"
            "  });\n"
            "  if (!response.ok) {\n"
            "    throw new Error(`Request failed: ${response.status}`);\n"
            "  }\n"
            "  return response.json();\n"
            "}\n"
            "```"
        )

    return None


def try_conversational_or_writing(prompt: str, messages: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Handle greetings, memory follow-ups, creative writing, planning, and structured brainstorming."""
    low = prompt.strip().lower()

    if re.fullmatch(r"(hi|hello|hey|yo|sup|good morning|good evening|good afternoon)[!.\s]*", low):
        return {
            "reply": "I am **SEATRON**—awake, listening, and ready. Ask me anything, give me a voice command, test a math or coding problem, or tell me to build a **3D animated video** in **MULTIPLEX**.",
            "sources": [],
        }

    if re.search(r"\b(who are you|what are you|your name|what can you do)\b", low):
        return {
            "reply": (
                "I am **SEATRON**, your independent AI voice assistant and **MULTIPLEX** 3D animation studio.\n\n"
                "- **Real-Time Knowledge**: I search live Google News, Wikipedia, and web references to answer factual questions with sources.\n"
                "- **Math & Logic**: I compute arithmetic, percentages, and unit conversions directly.\n"
                "- **Code & Live Preview**: I write HTML, CSS, JavaScript, and Python.\n"
                "- **3D Animated Videos**: Describe any scene and I direct it in **MULTIPLEX**.\n\n"
                "*(For full ChatGPT/Gemini frontier reasoning on open-ended tasks, you can also add a Gemini or OpenAI key in **API Keys & Settings**.)*"
            ),
            "sources": [],
        }

    # Conversation memory check
    prev_user_msgs = [m.get("content", "") for m in messages[:-1] if m.get("role") == "user" and m.get("content")]
    prev_asst_msgs = [m.get("content", "") for m in messages[:-1] if m.get("role") == "assistant" and m.get("content")]

    if re.search(r"\b(what did i just ask|what was my last|remember what i said)\b", low) and prev_user_msgs:
        return {
            "reply": f"Right before this, you asked: **\"{prev_user_msgs[-1]}\"**.",
            "sources": [],
        }

    if re.search(r"^(tell me more|explain more|elaborate|go deeper|why\??|give an example|simplify that|shorter)$", low) and prev_asst_msgs:
        last_topic = clean_topic_query(prev_user_msgs[-1]) if prev_user_msgs else ""
        if "shorter" in low or "simplify" in low:
            first_sent = prev_asst_msgs[-1].split(".")[0].strip()
            return {"reply": f"In short: {first_sent}.", "sources": []}
        if last_topic:
            k = fetch_google_and_wiki_knowledge(last_topic, include_news=False)
            wiki = k.get("wiki")
            if wiki and wiki.get("extract"):
                sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", wiki["extract"]) if s.strip()]
                deeper = " ".join(sentences[1:5]) or wiki["extract"]
                return {
                    "reply": f"Diving deeper into **{wiki['title']}**:\n\n{deeper}",
                    "sources": [{"title": f"Wikipedia: {wiki['title']}", "url": wiki["url"]}] if wiki.get("url") else [],
                }

    # Email / Poem / Story / Plan templates
    if re.search(r"\b(write|draft|compose)\b.*\bemail\b", low):
        subject = clean_topic_query(re.sub(r".*\bemail\b\s*(about|for|to)?", "", prompt, flags=re.IGNORECASE)) or "Quick Follow-Up"
        return {
            "reply": (
                f"Here is a clean, professional draft:\n\n"
                f"**Subject:** {subject.title()}\n\n"
                f"Hi [Name],\n\n"
                f"I hope you're doing well. I'm reaching out regarding **{subject}**. "
                f"I wanted to share a quick update and align on next steps so we can keep everything moving smoothly.\n\n"
                f"Please let me know what time works best for a brief check-in this week.\n\n"
                f"Best regards,\n[Your Name]"
            ),
            "sources": [],
        }

    if re.search(r"\b(write|make|tell)\b.*\b(poem|haiku|story)\b", low):
        topic = clean_topic_query(re.sub(r".*\b(poem|haiku|story)\b\s*(about|on)?", "", prompt, flags=re.IGNORECASE)) or "the cosmos"
        return {
            "reply": (
                f"**{topic.title()}**\n\n"
                f"In obsidian silence, a spark ignites,\n"
                f"Burning bright amber through infinite nights.\n"
                f"Questions take shape in a glowing design—\n"
                f"Every idea, a star in align."
            ),
            "sources": [],
        }

    return None


def synthesize_independent_reply(prompt: str, messages: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """Synthesize an intelligent ChatGPT-style SEATRON response using reasoning + live Google/Web info."""
    msgs = messages or [{"role": "user", "content": prompt}]

    # 1. Exact Math / Conversions
    math_ans = try_solve_math(prompt)
    if math_ans:
        return {"reply": math_ans, "sources": []}

    # 2. Conversational / Memory / Writing
    conv = try_conversational_or_writing(prompt, msgs)
    if conv:
        return conv

    # 3. Coding Requests
    code_ans = try_coding_assistant(prompt)
    if code_ans:
        return {"reply": code_ans, "sources": []}

    # 4. Comparison Queries ("X vs Y" or "difference between X and Y")
    cmp_match = re.search(r"(?:difference between|compare)\s+(.+?)\s+and\s+(.+)|(.+?)\s+vs\.?\s+(.+)", prompt, re.IGNORECASE)
    if cmp_match:
        a = clean_topic_query(cmp_match.group(1) or cmp_match.group(3) or "")
        b = clean_topic_query(cmp_match.group(2) or cmp_match.group(4) or "")
        if a and b:
            tech_words = {"python", "javascript", "java", "c++", "rust", "go", "swift", "ruby", "typescript", "react", "vue", "angular", "sql", "nosql"}
            hint = "tech" if (a.lower() in tech_words or b.lower() in tech_words) else ""
            ka = fetch_google_and_wiki_knowledge(a, include_news=False, topic_hint=hint)
            kb = fetch_google_and_wiki_knowledge(b, include_news=False, topic_hint=hint)
            sources = []
            wa, wb = ka.get("wiki"), kb.get("wiki")
            da, db = ka.get("ddg"), kb.get("ddg")
            sum_a = (wa and wa.get("extract")) or (da and da.get("text")) or f"No direct summary found for {a}."
            sum_b = (wb and wb.get("extract")) or (db and db.get("text")) or f"No direct summary found for {b}."
            if wa and wa.get("url"): sources.append({"title": f"Wikipedia: {wa['title']}", "url": wa["url"]})
            if wb and wb.get("url"): sources.append({"title": f"Wikipedia: {wb['title']}", "url": wb["url"]})
            return {
                "reply": (
                    f"### {a.title()} vs. {b.title()}\n\n"
                    f"**1. {a.title()}**\n{sum_a}\n\n"
                    f"**2. {b.title()}**\n{sum_b}"
                ),
                "sources": sources,
            }

    # 5. Live Knowledge Lookup (DuckDuckGo + Wikipedia + Google News when relevant)
    wants_news = bool(re.search(r"\b(news|latest|today|recent|current|2025|2026|update|happening|trending|price|score|release)\b", prompt.lower()))
    knowledge = fetch_google_and_wiki_knowledge(prompt, include_news=True)
    wiki = knowledge.get("wiki")
    ddg = knowledge.get("ddg")
    gnews = knowledge.get("googleNews") or []
    sources: list[dict[str, str]] = []
    sections: list[str] = []

    if ddg and ddg.get("text"):
        sections.append(f"**{ddg['heading']}** — {ddg['text']}")
        if ddg.get("url"):
            sources.append({"title": f"{ddg['source']}: {ddg['heading']}", "url": ddg["url"]})
    elif wiki and wiki.get("extract"):
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", wiki["extract"]) if s.strip()]
        lead = " ".join(sentences[:3])
        rest = sentences[3:6]
        block = f"**{wiki['title']}** — {lead}"
        if rest:
            block += "\n\n**Key Details:**\n" + "\n".join(f"- {r}" for r in rest)
        sections.append(block)
        if wiki.get("url"):
            sources.append({"title": f"Wikipedia: {wiki['title']}", "url": wiki["url"]})

    # Include Google News headlines when requested OR when no encyclopedic match existed
    if gnews and (wants_news or not sections):
        headline_lines = []
        for item in gnews[:4]:
            headline_lines.append(f"- **{item['title']}** (*{item['source']}*)")
            if item.get("link"):
                sources.append({"title": item["title"], "url": item["link"]})
        sections.append("### Latest Google News & Updates\n" + "\n".join(headline_lines))

    if not sections:
        reply = (
            f"I searched live web knowledge for **\"{prompt}\"**, but couldn't find an exact factual match.\n\n"
            "Try asking with specific keywords (for example: *\"Explain black holes\"*, *\"15% of 480\"*, *\"Python vs JavaScript\"*, or *\"Latest AI news\"*), "
            "or add a **Gemini / OpenAI** key in **API Keys & Settings** for full generative reasoning."
        )
    else:
        reply = "\n\n".join(sections)

    return {"reply": reply, "sources": sources, "knowledge": knowledge}


def build_gemini_contents(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Convert chat messages into Gemini REST API contents format."""
    contents: list[dict[str, Any]] = []
    for msg in messages:
        role = "model" if msg.get("role") == "assistant" else "user"
        parts: list[dict[str, Any]] = []

        text = (msg.get("content") or "").strip()
        if text:
            parts.append({"text": text})

        for att in msg.get("attachments") or []:
            att_type = att.get("kind", "text")
            if att_type == "image" and att.get("base64"):
                parts.append(
                    {
                        "inlineData": {
                            "mimeType": att.get("mimeType", "image/png"),
                            "data": att["base64"],
                        }
                    }
                )
            elif att.get("textContent"):
                name = att.get("name", "attachment")
                parts.append({"text": f"\n[Attached file: {name}]\n{att['textContent']}"})

        if parts:
            contents.append({"role": role, "parts": parts})
    return contents


def build_openai_messages(messages: list[dict[str, Any]], system_prompt: str) -> list[dict[str, Any]]:
    """Convert chat messages into OpenAI Chat Completions format."""
    out: list[dict[str, Any]] = []
    if system_prompt:
        out.append({"role": "system", "content": system_prompt})

    for msg in messages:
        role = msg.get("role", "user")
        attachments = msg.get("attachments") or []
        has_images = any(a.get("kind") == "image" and a.get("base64") for a in attachments)
        text = msg.get("content") or ""

        extra_text_blocks = [
            f"\n[Attached file: {a.get('name', 'file')}]\n{a['textContent']}"
            for a in attachments
            if a.get("kind") != "image" and a.get("textContent")
        ]
        full_text = (text + "".join(extra_text_blocks)).strip()

        if has_images:
            content_parts: list[dict[str, Any]] = []
            if full_text:
                content_parts.append({"type": "text", "text": full_text})
            for a in attachments:
                if a.get("kind") == "image" and a.get("base64"):
                    mime = a.get("mimeType", "image/png")
                    content_parts.append(
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:{mime};base64,{a['base64']}"},
                        }
                    )
            out.append({"role": role, "content": content_parts})
        else:
            out.append({"role": role, "content": full_text})

    return out


class SeatronHandler(SimpleHTTPRequestHandler):
    """HTTP handler serving static frontend assets and SEATRON API proxy endpoints."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        """Concise server log output."""
        sys.stdout.write(f"[SEATRON] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()

    def send_json(self, status: int, data: dict[str, Any]) -> None:
        """Send a JSON response."""
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self) -> dict[str, Any]:
        """Parse the request JSON body."""
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8", errors="replace")
        return json.loads(raw)

    def end_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/health":
            self.send_json(200, {"ok": True, "app": "SEATRON", "python": sys.version.split()[0]})
            return

        if parsed.path == "/api/network-info":
            port = self.server.server_port
            lan_ips: list[str] = []
            try:
                for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
                    if not ip.startswith("127.") and not ip.startswith("169.254.") and ip not in lan_ips:
                        lan_ips.append(ip)
            except Exception:
                pass
            self.send_json(
                200,
                {
                    "hostname": socket.gethostname(),
                    "port": port,
                    "localUrl": f"http://127.0.0.1:{port}",
                    "lanUrls": [f"http://{ip}:{port}" for ip in lan_ips],
                    "isPublicVisitor": not self._is_local_request(),
                },
            )
            return

        if parsed.path == "/api/config":
            is_local = self._is_local_request()
            allow_env = is_local or os.environ.get("NOVA_PUBLIC_USE_ENV_KEYS") == "1"
            cfg = load_local_config() if is_local else {}
            masked = {
                "provider": cfg.get("provider", os.environ.get("SEATRON_DEFAULT_PROVIDER", "independent")),
                "geminiModel": cfg.get("geminiModel", "gemini-3.5-flash-lite"),
                "groqModel": cfg.get("groqModel", "openai/gpt-oss-120b"),
                "openaiModel": cfg.get("openaiModel", "gpt-4o-mini"),
                "customBaseUrl": cfg.get("customBaseUrl", "http://localhost:11434/v1"),
                "customModel": cfg.get("customModel", "llama3.2"),
                "elevenLabsVoiceId": cfg.get("elevenLabsVoiceId", DEFAULT_ELEVENLABS_VOICE_ID),
                "googleGrounding": cfg.get("googleGrounding", True),
                "isPublicVisitor": not is_local,
                "hasGeminiKey": bool(cfg.get("geminiKey")) or (allow_env and bool(os.environ.get("GEMINI_API_KEY"))),
                "hasGroqKey": bool(cfg.get("groqKey")) or (allow_env and bool(os.environ.get("GROQ_API_KEY"))),
                "hasOpenaiKey": bool(cfg.get("openaiKey")) or (allow_env and bool(os.environ.get("OPENAI_API_KEY"))),
                "hasElevenLabsKey": bool(cfg.get("elevenLabsKey")) or (allow_env and bool(os.environ.get("ELEVENLABS_API_KEY"))),
            }
            self.send_json(200, masked)
            return

        if parsed.path == "/api/video/download":
            params = urllib.parse.parse_qs(parsed.query)
            uri = (params.get("uri") or [""])[0]
            api_key = (params.get("key") or [""])[0] or load_local_config().get("geminiKey", "")
            if not uri.startswith("https://"):
                self.send_json(400, {"error": "Invalid video URI"})
                return
            status, video_bytes = http_raw_request(uri, headers={"x-goog-api-key": api_key}, timeout=180)
            if status >= 400:
                self.send_json(502, {"error": f"Failed to fetch video (HTTP {status})"})
                return
            self.send_response(200)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Content-Length", str(len(video_bytes)))
            self.end_headers()
            self.wfile.write(video_bytes)
            return

        if parsed.path == "/":
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        try:
            body = self.read_json_body()
        except Exception as exc:
            self.send_json(400, {"error": f"Invalid JSON body: {exc}"})
            return

        if parsed.path == "/api/config":
            if not self._is_local_request():
                # Public visitors store their own keys in browser localStorage; never mutate host config.
                self.send_json(200, {"ok": True, "localSaved": False})
                return
            cfg = load_local_config()
            for key in (
                "provider",
                "geminiKey",
                "geminiModel",
                "groqKey",
                "groqModel",
                "openaiKey",
                "openaiModel",
                "customBaseUrl",
                "customModel",
                "customKey",
                "elevenLabsKey",
                "elevenLabsVoiceId",
                "googleGrounding",
            ):
                if key in body and body[key] is not None:
                    if key in ("geminiKey", "groqKey", "openaiKey", "customKey", "elevenLabsKey") and body[key] == "":
                        continue
                    cfg[key] = body[key]
            save_local_config(cfg)
            self.send_json(200, {"ok": True})
            return

        if parsed.path == "/api/independent-chat":
            prompt = (body.get("prompt") or "").strip()
            messages = body.get("messages") or [{"role": "user", "content": prompt}]
            result = synthesize_independent_reply(prompt, messages)
            self.send_json(200, result)
            return

        if parsed.path == "/api/knowledge":
            query = (body.get("query") or "").strip()
            self.send_json(200, fetch_google_and_wiki_knowledge(query))
            return

        if parsed.path == "/api/tts":
            self.handle_tts(body)
            return

        if parsed.path == "/api/stt":
            self.handle_stt(body)
            return

        if parsed.path == "/api/chat":
            self.handle_chat(body)
            return

        if parsed.path == "/api/image":
            self.handle_image(body)
            return

        if parsed.path == "/api/video/start":
            self.handle_video_start(body)
            return

        if parsed.path == "/api/video/status":
            self.handle_video_status(body)
            return

        self.send_json(404, {"error": "Unknown API endpoint"})

    def _is_local_request(self) -> bool:
        """Return True only for direct localhost connections."""
        if self.headers.get("X-Forwarded-For"):
            return False
        return self.client_address[0] in ("127.0.0.1", "::1")

    def _resolve_key(self, body: dict[str, Any], key_name: str, body_field: str = "apiKey") -> str:
        val = (body.get(body_field) or "").strip()
        if val:
            return val
        if self._is_local_request():
            local_val = (load_local_config().get(key_name) or "").strip()
            if local_val:
                return local_val
        if self._is_local_request() or os.environ.get("NOVA_PUBLIC_USE_ENV_KEYS") == "1":
            env_name = ENV_KEY_MAP.get(key_name, "")
            if env_name:
                return (os.environ.get(env_name) or "").strip()
        return ""

    def handle_stt(self, body: dict[str, Any]) -> None:
        audio_b64 = (body.get("audioBase64") or "").strip()
        mime_type = (body.get("mimeType") or "audio/webm").split(";")[0].strip()
        if not audio_b64:
            self.send_json(400, {"error": "audioBase64 is required"})
            return

        api_key = self._resolve_key(body, "geminiKey")
        if not api_key:
            self.send_json(400, {"error": "Gemini API key required for server voice transcription", "needsKey": True})
            return

        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {
                            "text": (
                                "Listen carefully to this audio clip. Return ONLY the exact spoken words as plain text, "
                                "with no quotes or commentary. If the audio is silent or contains no intelligible speech, "
                                "return exactly: [SILENCE]"
                            )
                        },
                        {"inlineData": {"mimeType": mime_type, "data": audio_b64}},
                    ],
                }
            ],
            "generationConfig": {"temperature": 0.0},
        }
        status, resp = 500, {}
        for m in ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview"):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent"
            status, resp = http_json_request(url, method="POST", headers={"x-goog-api-key": api_key}, payload=payload)
            if status < 400:
                break
            if status not in (404, 429, 503):
                break

        if status >= 400:
            err_msg = (resp.get("error") or {}).get("message") if isinstance(resp.get("error"), dict) else resp.get("error")
            self.send_json(status, {"error": err_msg or "Speech transcription failed"})
            return

        text = ""
        cands = resp.get("candidates") or []
        if cands:
            for p in cands[0].get("content", {}).get("parts", []):
                if "text" in p:
                    text += p["text"]
        text = text.strip()
        if not text or "[SILENCE]" in text.upper():
            text = ""
        self.send_json(200, {"transcript": text})

    def _request_elevenlabs_audio(self, api_key: str, voice_id: str, text: str) -> tuple[int, bytes]:
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{urllib.parse.quote(voice_id)}"
        payload = json.dumps(
            {
                "text": text[:1500],
                "model_id": "eleven_multilingual_v2",
                "voice_settings": {
                    "stability": 0.42,
                    "similarity_boost": 0.85,
                    "style": 0.48,
                    "use_speaker_boost": True,
                },
            }
        ).encode("utf-8")
        return http_raw_request(
            url,
            method="POST",
            headers={
                "xi-api-key": api_key,
                "Content-Type": "application/json",
                "Accept": "audio/mpeg",
            },
            body_bytes=payload,
            timeout=45,
        )

    def handle_tts(self, body: dict[str, Any]) -> None:
        text = (body.get("text") or "").strip()
        if not text:
            self.send_json(400, {"error": "Text is required"})
            return

        api_key = self._resolve_key(body, "elevenLabsKey", "elevenLabsKey")
        if not api_key:
            self.send_json(400, {"error": "ElevenLabs API key not configured", "needsKey": True})
            return

        voice_id = (
            body.get("voiceId")
            or load_local_config().get("elevenLabsVoiceId")
            or DEFAULT_ELEVENLABS_VOICE_ID
        ).strip()

        status, audio_bytes = self._request_elevenlabs_audio(api_key, voice_id, text)
        used_voice = voice_id
        # If ElevenLabs rejects a community library voice on free tier (402), auto-fallback to Callum villain premade voice
        if status == 402 and voice_id != FALLBACK_VILLAIN_VOICE_ID:
            status2, audio2 = self._request_elevenlabs_audio(api_key, FALLBACK_VILLAIN_VOICE_ID, text)
            if status2 < 400:
                status, audio_bytes = status2, audio2
                used_voice = FALLBACK_VILLAIN_VOICE_ID

        if status >= 400:
            err_text = audio_bytes.decode("utf-8", errors="replace")
            try:
                err_json = json.loads(err_text)
                msg = (err_json.get("detail") or {}).get("message") or err_json.get("error") or err_text
            except Exception:
                msg = err_text
            self.send_json(status, {"error": f"ElevenLabs TTS error: {msg}"})
            return

        self.send_response(200)
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Content-Length", str(len(audio_bytes)))
        self.send_header("X-Seatron-Voice-Used", used_voice)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(audio_bytes)

    def handle_chat(self, body: dict[str, Any]) -> None:
        provider = body.get("provider", "gemini")
        model = body.get("model") or ""
        messages = body.get("messages") or []
        system_prompt = body.get("systemPrompt") or ""
        temperature = float(body.get("temperature", 0.7))
        json_mode = bool(body.get("jsonMode", False))
        google_grounding = bool(body.get("googleGrounding", True))

        if provider == "gemini":
            api_key = self._resolve_key(body, "geminiKey")
            if not api_key:
                self.send_json(
                    400,
                    {"error": "Missing Gemini API key. Open Settings or use Independent Google Mode."},
                )
                return
            model = model or "gemini-3.5-flash-lite"
            if model in ("gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-1.5-flash"):
                model = "gemini-3.5-flash-lite"

            gen_config: dict[str, Any] = {"temperature": temperature}
            if json_mode:
                gen_config["responseMimeType"] = "application/json"

            # Inject free live Google News / Wikipedia context when query asks about current events or facts
            enriched_sys = system_prompt
            sources: list[dict[str, str]] = []
            last_user = next((m.get("content", "") for m in reversed(messages) if m.get("role") == "user"), "")
            if google_grounding and not json_mode and last_user and re.search(
                r"\b(news|latest|today|recent|current|2025|2026|who is|what is|price|score|release|update)\b",
                last_user.lower(),
            ):
                k = fetch_google_and_wiki_knowledge(last_user)
                snippets = []
                if k.get("wiki") and k["wiki"].get("extract"):
                    snippets.append(f"Wikipedia ({k['wiki']['title']}): {k['wiki']['extract']}")
                    if k["wiki"].get("url"):
                        sources.append({"title": f"Wikipedia: {k['wiki']['title']}", "url": k["wiki"]["url"]})
                if k.get("googleNews"):
                    snippets.append(
                        "Latest Google News:\n"
                        + "\n".join(f"- {n['title']} ({n['source']})" for n in k["googleNews"][:3])
                    )
                    for n in k["googleNews"][:3]:
                        if n.get("link"):
                            sources.append({"title": n["title"], "url": n["link"]})
                if snippets:
                    enriched_sys = (enriched_sys + "\n\nLive Google/Wikipedia context:\n" + "\n".join(snippets)).strip()

            payload: dict[str, Any] = {
                "contents": build_gemini_contents(messages),
                "generationConfig": gen_config,
            }
            if enriched_sys:
                payload["systemInstruction"] = {"parts": [{"text": enriched_sys}]}

            candidate_models = [model] + [
                m for m in ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview", "gemini-flash-lite-latest")
                if m != model
            ]
            status, resp = 500, {}
            used_model = model
            for cand_model in candidate_models:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(cand_model)}:generateContent"
                status, resp = http_json_request(
                    url,
                    method="POST",
                    headers={"x-goog-api-key": api_key},
                    payload=payload,
                )
                used_model = cand_model
                if status < 400:
                    break
                if status not in (404, 429, 503):
                    break

            if status >= 400:
                err_msg = (
                    resp.get("error", {}).get("message")
                    if isinstance(resp.get("error"), dict)
                    else resp.get("error")
                )
                self.send_json(status, {"error": err_msg or "Gemini API error", "raw": resp})
                return

            candidates = resp.get("candidates") or []
            text_parts = []
            if candidates:
                cand = candidates[0]
                for p in cand.get("content", {}).get("parts", []):
                    if "text" in p:
                        text_parts.append(p["text"])
            reply = "\n".join(text_parts).strip()
            self.send_json(200, {"reply": reply, "sources": sources, "model": used_model, "provider": "gemini"})
            return

        if provider in ("openai", "groq", "custom"):
            if provider == "openai":
                api_key = self._resolve_key(body, "openaiKey")
                if not api_key:
                    self.send_json(400, {"error": "Missing OpenAI API key. Open Settings to add your key."})
                    return
                base_url = "https://api.openai.com/v1"
                model = model or "gpt-4o-mini"
            elif provider == "groq":
                api_key = self._resolve_key(body, "groqKey")
                if not api_key:
                    self.send_json(400, {"error": "Missing Groq API key. Open Settings to add your free Groq key."})
                    return
                base_url = "https://api.groq.com/openai/v1"
                model = model or "openai/gpt-oss-120b"
                if model == "llama-3.3-70b-versatile":
                    model = "openai/gpt-oss-120b"
            else:
                api_key = self._resolve_key(body, "customKey") or "ollama"
                base_url = (
                    body.get("baseUrl")
                    or load_local_config().get("customBaseUrl")
                    or "http://localhost:11434/v1"
                ).rstrip("/")
                model = model or "llama3.2"

            enriched_system = system_prompt
            last_user = next((m.get("content", "") for m in reversed(messages) if m.get("role") == "user"), "")
            if google_grounding and not json_mode and last_user and re.search(
                r"\b(news|latest|today|recent|current|2025|2026|who is|what is|price|score|release|update)\b",
                last_user.lower(),
            ):
                k = fetch_google_and_wiki_knowledge(last_user)
                snippets = []
                if k.get("wiki") and k["wiki"].get("extract"):
                    snippets.append(f"Wikipedia ({k['wiki']['title']}): {k['wiki']['extract']}")
                if k.get("googleNews"):
                    snippets.append(
                        "Google News headlines:\n"
                        + "\n".join(f"- {n['title']} ({n['source']})" for n in k["googleNews"][:3])
                    )
                if snippets:
                    enriched_system += "\n\nLive Google/Wikipedia context:\n" + "\n".join(snippets)

            cand_list = (
                [model] + [m for m in ("openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b") if m != model]
                if provider == "groq"
                else [model]
            )
            status, resp = 500, {}
            used_model = model
            for cand_model in cand_list:
                payload = {
                    "model": cand_model,
                    "messages": build_openai_messages(messages, enriched_system),
                    "temperature": temperature,
                }
                if json_mode:
                    payload["response_format"] = {"type": "json_object"}

                status, resp = http_json_request(
                    f"{base_url}/chat/completions",
                    method="POST",
                    headers={"Authorization": f"Bearer {api_key}"},
                    payload=payload,
                )
                used_model = cand_model
                if status < 400 or status not in (404, 429, 503):
                    break
            model = used_model
            if status >= 400:
                err_msg = (
                    resp.get("error", {}).get("message")
                    if isinstance(resp.get("error"), dict)
                    else resp.get("error")
                )
                self.send_json(status, {"error": err_msg or "API error", "raw": resp})
                return

            choices = resp.get("choices") or []
            reply = ""
            if choices:
                reply = choices[0].get("message", {}).get("content", "") or ""
            self.send_json(200, {"reply": reply, "model": model, "provider": provider})
            return

        self.send_json(400, {"error": f"Unsupported provider: {provider}"})

    def handle_image(self, body: dict[str, Any]) -> None:
        provider = body.get("provider", "gemini")
        prompt = (body.get("prompt") or "").strip()
        if not prompt:
            self.send_json(400, {"error": "Prompt is required"})
            return

        if provider == "gemini":
            api_key = self._resolve_key(body, "geminiKey")
            if not api_key:
                self.send_json(400, {"error": "Missing Gemini API key."})
                return
            model = body.get("model") or "gemini-2.5-flash-image"
            if model.startswith("imagen"):
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:predict"
                payload = {"instances": [{"prompt": prompt}], "parameters": {"sampleCount": 1}}
                status, resp = http_json_request(
                    url, method="POST", headers={"x-goog-api-key": api_key}, payload=payload
                )
                if status >= 400:
                    err_msg = (
                        resp.get("error", {}).get("message")
                        if isinstance(resp.get("error"), dict)
                        else resp.get("error")
                    )
                    self.send_json(status, {"error": err_msg or "Imagen error"})
                    return
                preds = resp.get("predictions") or []
                if preds and preds[0].get("bytesBase64Encoded"):
                    mime = preds[0].get("mimeType", "image/png")
                    b64 = preds[0]["bytesBase64Encoded"]
                    self.send_json(200, {"dataUrl": f"data:{mime};base64,{b64}", "model": model})
                    return
                self.send_json(500, {"error": "No image returned by Imagen"})
                return

            url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:generateContent"
            payload = {
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]},
            }
            status, resp = http_json_request(
                url, method="POST", headers={"x-goog-api-key": api_key}, payload=payload
            )
            if status >= 400:
                err_msg = (
                    resp.get("error", {}).get("message")
                    if isinstance(resp.get("error"), dict)
                    else resp.get("error")
                )
                self.send_json(status, {"error": err_msg or "Gemini image error"})
                return
            candidates = resp.get("candidates") or []
            if candidates:
                for part in candidates[0].get("content", {}).get("parts", []):
                    inline = part.get("inlineData")
                    if inline and inline.get("data"):
                        mime = inline.get("mimeType", "image/png")
                        self.send_json(
                            200, {"dataUrl": f"data:{mime};base64,{inline['data']}", "model": model}
                        )
                        return
            self.send_json(
                500,
                {"error": "Model did not return an image. Try gemini-2.5-flash-image or imagen-3.0-generate-002."},
            )
            return

        if provider == "openai":
            api_key = self._resolve_key(body, "openaiKey")
            if not api_key:
                self.send_json(400, {"error": "Missing OpenAI API key."})
                return
            model = body.get("model") or "dall-e-3"
            payload = {
                "model": model,
                "prompt": prompt,
                "n": 1,
                "size": "1024x1024",
                "response_format": "b64_json",
            }
            status, resp = http_json_request(
                "https://api.openai.com/v1/images/generations",
                method="POST",
                headers={"Authorization": f"Bearer {api_key}"},
                payload=payload,
            )
            if status >= 400:
                err_msg = (
                    resp.get("error", {}).get("message")
                    if isinstance(resp.get("error"), dict)
                    else resp.get("error")
                )
                self.send_json(status, {"error": err_msg or "OpenAI image error"})
                return
            items = resp.get("data") or []
            if items and items[0].get("b64_json"):
                self.send_json(
                    200, {"dataUrl": f"data:image/png;base64,{items[0]['b64_json']}", "model": model}
                )
                return
            if items and items[0].get("url"):
                self.send_json(200, {"dataUrl": items[0]["url"], "model": model})
                return
            self.send_json(500, {"error": "No image returned"})
            return

        self.send_json(400, {"error": "Image generation requires Gemini or OpenAI provider."})

    def handle_video_start(self, body: dict[str, Any]) -> None:
        api_key = self._resolve_key(body, "geminiKey")
        if not api_key:
            self.send_json(400, {"error": "Gemini API key required for Cloud Veo video generation."})
            return
        prompt = (body.get("prompt") or "").strip()
        if not prompt:
            self.send_json(400, {"error": "Prompt is required"})
            return
        model = body.get("model") or "veo-2.0-generate-001"
        aspect_ratio = body.get("aspectRatio") or "16:9"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:predictLongRunning"
        payload = {
            "instances": [{"prompt": prompt}],
            "parameters": {"aspectRatio": aspect_ratio},
        }
        status, resp = http_json_request(
            url, method="POST", headers={"x-goog-api-key": api_key}, payload=payload
        )
        if status >= 400:
            err_msg = (
                resp.get("error", {}).get("message")
                if isinstance(resp.get("error"), dict)
                else resp.get("error")
            )
            self.send_json(status, {"error": err_msg or "Veo API error", "raw": resp})
            return
        self.send_json(200, {"operationName": resp.get("name"), "raw": resp})

    def handle_video_status(self, body: dict[str, Any]) -> None:
        api_key = self._resolve_key(body, "geminiKey")
        op_name = (body.get("operationName") or "").strip()
        if not api_key or not op_name:
            self.send_json(400, {"error": "Missing API key or operationName"})
            return
        url = f"https://generativelanguage.googleapis.com/v1beta/{op_name}"
        status, resp = http_json_request(url, method="GET", headers={"x-goog-api-key": api_key})
        if status >= 400:
            err_msg = (
                resp.get("error", {}).get("message")
                if isinstance(resp.get("error"), dict)
                else resp.get("error")
            )
            self.send_json(status, {"error": err_msg or "Veo status check error"})
            return

        done = bool(resp.get("done"))
        video_uri = None
        if done:
            response_obj = resp.get("response") or {}
            gen_resp = response_obj.get("generateVideoResponse") or {}
            samples = gen_resp.get("generatedSamples") or []
            if samples:
                video_uri = samples[0].get("video", {}).get("uri")
        self.send_json(200, {"done": done, "videoUri": video_uri, "error": resp.get("error")})


def main() -> None:
    mimetypes.add_type("application/javascript", ".js")
    mimetypes.add_type("text/css", ".css")
    mimetypes.add_type("application/manifest+json", ".webmanifest")
    mimetypes.add_type("image/svg+xml", ".svg")

    host = DEFAULT_HOST
    port = DEFAULT_PORT
    server = None
    for candidate in range(port, port + 10):
        try:
            server = ThreadingHTTPServer((host, candidate), SeatronHandler)
            port = candidate
            break
        except OSError:
            continue

    if server is None:
        raise RuntimeError("Could not bind to an available port")

    print(f"SEATRON running locally at http://127.0.0.1:{port}", flush=True)
    try:
        for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
            if not ip.startswith("127.") and not ip.startswith("169.254."):
                print(f"SEATRON network URL (other computers on Wi-Fi): http://{ip}:{port}", flush=True)
    except Exception:
        pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down SEATRON...", flush=True)
        server.shutdown()


if __name__ == "__main__":
    main()
