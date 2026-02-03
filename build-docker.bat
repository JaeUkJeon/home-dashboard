@echo off
REM Home Dashboard - Docker Build Script for Windows

echo Building Home Dashboard for Docker...

REM Check if .env exists
if not exist .env (
    echo .env file not found. Creating from .env.example...
    if exist .env.example (
        copy .env.example .env
        echo Created .env file. Please edit it with your settings!
        exit /b 1
    ) else (
        echo .env.example not found!
        exit /b 1
    )
)

REM Check if 3D model exists
if not exist static\models\home.glb (
    echo 3D model not found at static\models\home.glb
    echo Please add your 3D model file before building.
    exit /b 1
)

REM Build Docker image
echo Building Docker image...
docker build -t home-dashboard:latest .

echo Build complete!
echo.
echo Next steps:
echo   1. Review your .env configuration
echo   2. Run: docker-compose up -d
echo   3. Access at: http://localhost:3000
echo.
pause
