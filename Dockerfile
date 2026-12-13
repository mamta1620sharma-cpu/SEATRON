FROM python:3.12-slim

WORKDIR /app
COPY . .
RUN rm -f .nova_config.json

ENV PORT=8765
ENV NOVA_HOST=0.0.0.0
EXPOSE 8765

CMD ["python", "-u", "server.py"]
