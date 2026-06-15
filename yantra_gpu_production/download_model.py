import os
import sys
from pathlib import Path

from huggingface_hub import snapshot_download, login


def _truthy(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "y", "on"}


def model_looks_complete(model_dir: Path) -> bool:
    required_any = ["config.json", "model.safetensors.index.json", "pytorch_model.bin.index.json"]
    if (model_dir / ".download_complete").exists() and any((model_dir / f).exists() for f in required_any):
        return True
    return any((model_dir / f).exists() for f in required_any) and any(model_dir.glob("*.safetensors"))


def main() -> int:
    auto_download = _truthy(os.getenv("MODEL_AUTO_DOWNLOAD", "false"))
    model_dir = Path(os.getenv("GEMMA_MODEL_PATH", "/app/models/gemma-model"))
    repo_id = os.getenv("HF_MODEL_ID", "google/gemma-3-4b-it")
    token = os.getenv("HF_TOKEN")

    print(f"MODEL_AUTO_DOWNLOAD={auto_download}")
    print(f"HF_MODEL_ID={repo_id}")
    print(f"GEMMA_MODEL_PATH={model_dir}")

    if model_looks_complete(model_dir):
        print(f"Model already exists at {model_dir}. Skipping download.")
        return 0

    if not auto_download:
        print(
            f"Model not found at {model_dir} and MODEL_AUTO_DOWNLOAD=false. "
            "Either mount the model directory or set MODEL_AUTO_DOWNLOAD=true.",
            file=sys.stderr,
        )
        return 20

    model_dir.mkdir(parents=True, exist_ok=True)

    if token:
        login(token=token, add_to_git_credential=False)

    print("Downloading Hugging Face model. This happens only when the PVC/volume is empty.")
    try:
        snapshot_download(
            repo_id=repo_id,
            local_dir=str(model_dir),
            token=token,
            resume_download=True,
            local_dir_use_symlinks=False,
        )
    except TypeError:
        snapshot_download(
            repo_id=repo_id,
            local_dir=str(model_dir),
            token=token,
            resume_download=True,
        )

    (model_dir / ".download_complete").write_text("ok\n", encoding="utf-8")
    print(f"Model download complete: {model_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
