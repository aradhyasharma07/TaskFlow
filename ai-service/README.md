# TaskFlow AI Smart Study Planner Microservice

Independent Python + FastAPI + Scikit-learn microservice for personalized task duration estimation and study schedule generation.

## Setup & Startup

```bash
cd ai-service
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

## Environment Variables
- `PORT` (optional, default `8000` when launched via `python main.py`)
- `AI_SERVICE_API_KEY` (recommended in production; must match Express `AI_SERVICE_API_KEY`)

## Run Python Unit Tests

```bash
python -m unittest discover -s tests -v
```
