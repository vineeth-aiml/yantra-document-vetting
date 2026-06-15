@echo off
set VERSION=%1
if "%VERSION%"=="" set VERSION=v1
if not exist dist-images mkdir dist-images
docker build -f Dockerfile.ocr.gpu -t yantra-ocr-gpu:%VERSION% .
if errorlevel 1 exit /b 1
docker build -f Dockerfile.frontend -t yantra-frontend:%VERSION% .
if errorlevel 1 exit /b 1
docker pull postgres:16-alpine
if errorlevel 1 exit /b 1
docker save -o dist-images\yantra-ocr-gpu-%VERSION%.tar yantra-ocr-gpu:%VERSION%
docker save -o dist-images\yantra-frontend-%VERSION%.tar yantra-frontend:%VERSION%
docker save -o dist-images\postgres-16-alpine.tar postgres:16-alpine
dir dist-images
