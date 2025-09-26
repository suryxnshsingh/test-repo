#!/bin/bash

echo "🚀 DeFi Arbitrage Bot - Deployment Script"
echo "========================================="

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    exit 1
fi

# Check Node version
NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version 18+ required. Current version: $(node --version)"
    exit 1
fi

echo "✅ Node.js version: $(node --version)"

# Install dependencies if not present
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm install
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install dependencies"
        exit 1
    fi
else
    echo "✅ Dependencies already installed"
fi

# Create .env if it doesn't exist
if [ ! -f ".env" ]; then
    echo "⚙️  Creating .env file..."
    cp .env.example .env
    echo "📝 Please edit .env file with your RPC URL before starting the bot"
    echo "   You can use these free RPC providers:"
    echo "   - Infura: https://infura.io (free tier)"
    echo "   - Alchemy: https://alchemy.com (free tier)" 
    echo "   - Public RPC: https://eth.llamarpc.com (rate limited)"
else
    echo "✅ .env file exists"
fi

# Check if RPC URL is configured
if grep -q "your_rpc_url_here\|YOUR_INFURA_KEY" .env; then
    echo "⚠️  WARNING: Please configure ETHEREUM_RPC_URL in .env file"
    echo "   Current .env contains placeholder values"
fi

# Create logs directory
mkdir -p logs

echo ""
echo "✅ Deployment setup complete!"
echo ""
echo "🔧 Quick Setup Commands:"
echo "  1. Configure RPC:     nano .env"
echo "  2. Run tests:         npm test"
echo "  3. Start bot:         npm start"
echo "  4. Test triangular:   node triangular-test.js"
echo "  5. Real-world test:   node real-test.js"
echo ""
echo "🌐 Next steps:"
echo "  1. Edit .env and add your Ethereum RPC URL"
echo "  2. Run 'npm test' to verify everything works"
echo "  3. Run 'npm start' to start the bot"
echo ""