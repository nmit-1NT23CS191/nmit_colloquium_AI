FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for Tesseract OCR, Poppler (for pdf2image), and OpenCV
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    poppler-utils \
    libgl1 \
    libglib2.0-0 \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
# The backend imports bcrypt, but it is not declared in requirements.txt.
RUN pip install --no-cache-dir -r requirements.txt bcrypt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
