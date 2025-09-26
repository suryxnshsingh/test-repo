module.exports = {
  ETHEREUM: {
    WETH: {
      address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      symbol: 'WETH',
      name: 'Wrapped Ether',
      decimals: 18,
      isStable: false
    },
    USDT: {
      address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
      symbol: 'USDT',
      name: 'Tether USD',
      decimals: 6,
      isStable: true
    },
    USDC: {
      address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      symbol: 'USDC',
      name: 'USD Coin',
      decimals: 6,
      isStable: true
    },
    DAI: {
      address: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
      symbol: 'DAI',
      name: 'Dai Stablecoin',
      decimals: 18,
      isStable: true
    },
    WBTC: {
      address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
      symbol: 'WBTC',
      name: 'Wrapped BTC',
      decimals: 8,
      isStable: false
    },
    LINK: {
      address: '0x514910771AF9Ca656af840dff83E8264EcF986CA',
      symbol: 'LINK',
      name: 'Chainlink',
      decimals: 18,
      isStable: false
    },
    UNI: {
      address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
      symbol: 'UNI',
      name: 'Uniswap Token',
      decimals: 18,
      isStable: false
    },
    MATIC: {
      address: '0x7D1AfA7B718fb893dB30A3aBc0Cfc608AaCfeBB0',
      symbol: 'MATIC',
      name: 'Polygon',
      decimals: 18,
      isStable: false
    },
    AAVE: {
      address: '0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9',
      symbol: 'AAVE',
      name: 'Aave Token',
      decimals: 18,
      isStable: false
    },
    CRV: {
      address: '0xD533a949740bb3306d119CC777fa900bA034cd52',
      symbol: 'CRV',
      name: 'Curve DAO Token',
      decimals: 18,
      isStable: false
    }
  },

  POLYGON: {
    WMATIC: {
      address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
      symbol: 'WMATIC',
      name: 'Wrapped Matic',
      decimals: 18,
      isStable: false
    },
    USDC: {
      address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
      symbol: 'USDC',
      name: 'USD Coin',
      decimals: 6,
      isStable: true
    },
    USDT: {
      address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
      symbol: 'USDT',
      name: 'Tether USD',
      decimals: 6,
      isStable: true
    },
    DAI: {
      address: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
      symbol: 'DAI',
      name: 'Dai Stablecoin',
      decimals: 18,
      isStable: true
    }
  },

  getTokenByAddress(address, network = 'ETHEREUM') {
    const tokens = this[network];
    if (!tokens) return null;
    
    return Object.values(tokens).find(token => 
      token.address && token.address.toLowerCase() === address.toLowerCase()
    );
  },

  getTokenBySymbol(symbol, network = 'ETHEREUM') {
    const tokens = this[network];
    if (!tokens) return null;
    
    return tokens[symbol] || null;
  },

  getAllTokens(network = 'ETHEREUM') {
    return this[network] || {};
  },

  getStablecoins(network = 'ETHEREUM') {
    const tokens = this[network];
    if (!tokens) return [];
    
    return Object.values(tokens).filter(token => token.isStable);
  },

  getArbitrageTriangles(network = 'ETHEREUM') {
    const tokens = this[network];
    if (!tokens) return [];
    
    return [
      ['WETH', 'USDT', 'DAI'],
      ['WETH', 'USDC', 'DAI'],
      ['WETH', 'USDT', 'USDC'],
      ['USDT', 'USDC', 'DAI']
    ];
  }
};