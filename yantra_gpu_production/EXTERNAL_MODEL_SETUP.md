# Gemma external model setup

The backend supports two modes:

```env
OCR_MODE=mock
```

No model is loaded. This is best for testing login, dashboards, PO creation, upload, submit, approve/return, and PostgreSQL persistence.

```env
OCR_MODE=gemma
GEMMA_MODEL_PATH=/app/models/gemma-model
```

Loads a local Gemma model from the mounted `./models/gemma-model` folder.

Expected host folder:

```text
project-root/
└── models/
    └── gemma-model/
        ├── config.json
        ├── tokenizer files
        └── model weights
```

The model remains outside the Docker image. This keeps the image small and avoids build failures when model files are missing.
