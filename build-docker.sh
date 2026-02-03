#!/bin/bash

# Home Dashboard - Docker Build Script

set -e

echo "🏠 Building Home Dashboard for Docker..."

# Check if .env exists
if [ ! -f .env ]; then
    echo "⚠️  .env file not found. Creating from .env.example..."
    if [ -f .env.example ]; then
        cp .env.example .env
        echo "✅ Created .env file. Please edit it with your settings!"
        exit 1
    else
        echo "❌ .env.example not found!"
        exit 1
    fi
fi

# Check if 3D model exists
if [ ! -f static/models/home.glb ]; then
    echo "⚠️  3D model not found at static/models/home.glb"
    echo "   Please add your 3D model file before building."
    exit 1
fi

# Build Docker image
echo "📦 Building Docker image..."
docker build -t home-dashboard:latest .

echo "✅ Build complete!"
echo ""
echo "Next steps:"
echo "  1. Review your .env configuration"
echo "  2. Run: docker-compose up -d"
echo "  3. Access at: http://localhost:3000"
echo ""
