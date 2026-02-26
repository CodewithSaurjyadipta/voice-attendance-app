#!/bin/bash

# Voice Attendance App Deployment Script
# This script helps deploy the app locally or on a VPS

set -e

echo "🎓 Voice Attendance App Deployment"
echo "=================================="

# Check if Docker is available
if ! command -v docker &> /dev/null; then
    echo "❌ Docker not found. Please install Docker first."
    exit 1
fi

if ! command -v docker-compose &> /dev/null && ! command -v docker compose &> /dev/null; then
    echo "❌ Docker Compose not found. Please install Docker Compose first."
    exit 1
fi

# Set up environment
if [ -f ".env.production" ]; then
    echo "📝 Using production environment configuration..."
    cp .env.production .env
else
    echo "⚠️  No production config found, using development config"
fi

# Check if we should deploy with HTTPS
echo ""
read -p "🔐 Do you want to deploy with HTTPS support? (y/N): " use_https
if [[ $use_https =~ ^[Yy]$ ]]; then
    echo "📡 HTTPS deployment selected."
    
    read -p "🌐 Enter your domain name (e.g., yourdomain.com): " domain_name
    if [ ! -z "$domain_name" ]; then
        # Update Caddyfile with the domain
        cat > Caddyfile << EOF
${domain_name} {
    encode zstd gzip
    reverse_proxy app:3000
    
    # Security headers
    header {
        -Server
        X-Frame-Options "SAMEORIGIN"
        X-XSS-Protection "1; mode=block"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "strict-origin-when-cross-origin"
    }
}
EOF
        echo "✅ Updated Caddyfile for domain: $domain_name"
        
        # Deploy with Caddy
        echo "🚀 Starting deployment with HTTPS..."
        docker compose up -d mysql app caddy
        
        echo ""
        echo "🎉 Deployment complete!"
        echo "📱 Your app is available at: https://$domain_name"
        echo "🔧 phpMyAdmin: http://$domain_name:8080 (or http://yourip:8080)"
    else
        echo "❌ Domain name required for HTTPS deployment"
        exit 1
    fi
else
    echo "🔧 Local deployment selected."
    
    # Deploy without Caddy
    echo "🚀 Starting deployment..."
    docker compose up -d mysql app phpmyadmin
    
    echo ""
    echo "🎉 Deployment complete!"
    echo "📱 Your app is available at: http://localhost:3000"
    echo "🔧 phpMyAdmin: http://localhost:8080"
fi

echo ""
echo "📊 Service Status:"
docker compose ps

echo ""
echo "📋 Default Login Credentials:"
echo "   Admin: admin / admin123"
echo "   Demo Teacher: teacher1 / demo123"

echo ""
echo "🔍 To view logs: docker compose logs -f"
echo "🛑 To stop: docker compose down"
echo "🗑️  To remove all data: docker compose down -v"

echo ""
echo "✨ Your Voice Attendance App is now running!"
