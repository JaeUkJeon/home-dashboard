# Docker Deployment Guide

## Prerequisites

1. Docker and Docker Compose installed on your Synology NAS
2. Home Assistant with long-lived access token
3. Your 3D model file (home.glb)

## Quick Start

### 1. Environment Configuration

Copy the example environment file and configure it:

```bash
cp .env.example .env
```

Edit `.env` file with your settings:

```bash
# Home Assistant URL (must be accessible from container)
PRIVATE_HA_URL=http://192.168.1.100:8123

# Get this from Home Assistant Profile > Long-Lived Access Tokens
PRIVATE_HA_TOKEN=eyJ0eXAiOiJKV1QiLCJhbGc...

# Generate a random secret (use: openssl rand -hex 32)
PRIVATE_SESSION_SECRET=your_random_32_character_hex_string
```

### 2. Build and Run

Using Docker Compose (recommended):

```bash
docker-compose up -d
```

Or using Docker directly:

```bash
# Build image
docker build -t home-dashboard .

# Run container
docker run -d \
  --name home-dashboard \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  -v $(pwd)/static/models:/app/static/models:ro \
  --env-file .env \
  --restart unless-stopped \
  home-dashboard
```

### 3. Access

Open your browser and navigate to:
```
http://your-nas-ip:3000
```

## Synology NAS Specific Instructions

### Using Synology Container Manager (Docker GUI)

1. **Upload Files**
    - Copy all project files to your NAS (e.g., `/volume1/docker/home-dashboard`)
    - Include: Dockerfile, docker-compose.yml, package.json, etc.

2. **Build Image**
    - Open Container Manager
    - Go to Image > Add > Build from Dockerfile
    - Select the folder with your Dockerfile
    - Name: `home-dashboard`
    - Click Build

3. **Create Container**
    - Go to Container > Create
    - Select `home-dashboard` image
    - Container Name: `home-dashboard`
    - Enable auto-restart
    - Port Settings: Local Port 3000 → Container Port 3000
    - Volume Settings:
        - Add folder: `/volume1/docker/home-dashboard/data` → `/app/data`
        - Add folder: `/volume1/docker/home-dashboard/static/models` → `/app/static/models` (read-only)
    - Environment Variables:
        - Add all variables from .env file
    - Click Apply

### Using SSH (Advanced)

```bash
# SSH into your NAS
ssh admin@your-nas-ip

# Navigate to your project folder
cd /volume1/docker/home-dashboard

# Build and run
sudo docker-compose up -d

# Check logs
sudo docker-compose logs -f

# Stop
sudo docker-compose down
```

## Volume Mounts

- `/app/data` - Marker positions (persistent)
- `/app/static/models` - 3D model files (read-only)

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| PRIVATE_HA_URL | Yes | Home Assistant URL (http://ip:8123) |
| PRIVATE_HA_TOKEN | Yes | Long-lived access token |
| PRIVATE_SESSION_SECRET | Yes | Random secret for JWT signing |
| PRIVATE_SESSION_COOKIE_NAME | No | Cookie name (default: home_dash_session) |
| PORT | No | Server port (default: 3000) |
| HOST | No | Bind host (default: 0.0.0.0) |

## Updating

### With Docker Compose

```bash
# Pull latest changes
git pull

# Rebuild and restart
docker-compose up -d --build
```

### Manual

```bash
# Stop container
docker stop home-dashboard
docker rm home-dashboard

# Rebuild
docker build -t home-dashboard .

# Run new container
docker run -d \
  --name home-dashboard \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  --env-file .env \
  --restart unless-stopped \
  home-dashboard
```

## Troubleshooting

### Check container logs
```bash
docker logs home-dashboard
docker logs -f home-dashboard  # Follow logs
```

### Container won't start
- Check environment variables are set correctly
- Ensure Home Assistant URL is accessible from container
- Verify port 3000 is not already in use

### Can't connect to Home Assistant
- Use IP address instead of hostname
- Ensure network connectivity (try `docker exec home-dashboard ping your-ha-ip`)
- Check firewall rules on NAS and Home Assistant

### Data not persisting
- Verify volume mount: `docker inspect home-dashboard | grep Mounts -A 10`
- Check permissions on data folder: `ls -la data/`

### 3D model not loading
- Ensure `home.glb` is in `static/models/` folder
- Check file permissions (should be readable)
- Verify volume mount is correct

## Security Notes

1. **Never commit `.env` file** - It contains secrets
2. **Use strong SESSION_SECRET** - Generate with: `openssl rand -hex 32`
3. **Restrict network access** - Use firewall rules or reverse proxy
4. **Keep updated** - Regularly rebuild image with latest dependencies

## Reverse Proxy (Optional)

### Nginx Example

```nginx
server {
    listen 80;
    server_name home.example.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

## Performance Tuning

For better performance on Synology NAS:

1. **Memory Limit** (docker-compose.yml):
```yaml
services:
  home-dashboard:
    mem_limit: 512m
    mem_reservation: 256m
```

2. **CPU Limit**:
```yaml
services:
  home-dashboard:
    cpus: 1.0
```

## Backup

Backup the following:
- `/app/data/markers.json` - Marker positions
- `.env` - Configuration (store securely)
- `static/models/home.glb` - Your 3D model

```bash
# Quick backup script
tar -czf home-dashboard-backup-$(date +%Y%m%d).tar.gz \
  data/ \
  .env \
  static/models/
```

## Support

For issues:
1. Check logs: `docker logs home-dashboard`
2. Verify environment variables
3. Test Home Assistant connectivity
4. Check GitHub issues
