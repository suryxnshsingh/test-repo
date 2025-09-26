const express = require('express');
const { formatSuccess, calculatePagination, formatOpportunityData, createApiMeta } = require('../utils/responseFormatter');
const { 
  validateOpportunityQuery, 
  validateId, 
  validateNumericParam,
  validateTimeframe,
  validateStringParam
} = require('../middleware/validator');
const { ApiErrors, asyncHandler, handleDatabaseError } = require('../middleware/errorHandler');

function createOpportunityRoutes(dbOrRepository) {
  const router = express.Router();
  
  // Handle both SQLite connection and repository objects
  let repository;
  if (dbOrRepository && typeof dbOrRepository.create === 'function') {
    // It's already a repository
    repository = dbOrRepository;
  } else {
    // It's a database connection, create SQLite repository
    const OpportunityRepository = require('../../database/opportunityRepository');
    repository = new OpportunityRepository(dbOrRepository);
  }

  /**
   * GET /api/opportunities
   * List all opportunities with filtering and pagination
   */
  router.get('/', 
    validateOpportunityQuery,
    asyncHandler(async (req, res) => {
      try {
        const { 
          limit, 
          offset, 
          type, 
          profitable, 
          start_date, 
          end_date, 
          order_by, 
          order_dir,
          pair_name 
        } = req.query;

        let opportunities = [];
        let total = 0;

        // Apply filtering logic
        if (start_date && end_date) {
          // Date range filtering
          opportunities = await repository.findByDateRange(start_date, end_date, 1000);
          total = opportunities.length;
        } else if (type && profitable !== undefined) {
          // Type + profitability filtering
          const allOfType = await repository.findByType(type, 1000);
          opportunities = profitable 
            ? allOfType.filter(o => o.is_profitable)
            : allOfType.filter(o => !o.is_profitable);
          total = opportunities.length;
        } else if (type) {
          // Type filtering only
          opportunities = await repository.findByType(type, 1000);
          total = opportunities.length;
        } else if (profitable !== undefined) {
          // Profitability filtering only
          if (profitable) {
            opportunities = await repository.findProfitable(1000);
          } else {
            const allOpps = await repository.findAll({ limit: 1000, offset: 0 });
            opportunities = allOpps.filter(o => !o.is_profitable);
          }
          total = opportunities.length;
        } else if (pair_name) {
          // Pair name filtering
          opportunities = await repository.findByPair(pair_name, 1000);
          total = opportunities.length;
        } else {
          // No filtering - get all with proper database pagination
          opportunities = await repository.findAll({
            limit: 1000, // Get more for manual filtering/sorting
            offset: 0,
            orderBy: order_by || 'timestamp',
            orderDir: order_dir || 'DESC'
          });
          total = await repository.count();
        }

        // Apply manual sorting if needed (when we fetched subset)
        if (start_date || type || profitable !== undefined || pair_name) {
          opportunities.sort((a, b) => {
            const field = order_by || 'timestamp';
            const direction = order_dir === 'ASC' ? 1 : -1;
            
            let aVal = a[field];
            let bVal = b[field];
            
            // Handle different data types
            if (field.includes('_usd') || field.includes('percent')) {
              aVal = parseFloat(aVal) || 0;
              bVal = parseFloat(bVal) || 0;
            } else if (field === 'timestamp' || field === 'created_at') {
              aVal = new Date(aVal);
              bVal = new Date(bVal);
            }
            
            if (aVal < bVal) return -1 * direction;
            if (aVal > bVal) return 1 * direction;
            return 0;
          });
        }

        // Apply pagination
        const paginatedData = opportunities.slice(offset, offset + limit);
        const pagination = calculatePagination(total, limit, offset);

        // Format opportunity data
        const formattedData = paginatedData.map(formatOpportunityData);

        // Create metadata
        const meta = createApiMeta('/api/opportunities', {
          filters: {
            type: type || null,
            profitable: profitable !== undefined ? profitable : null,
            date_range: start_date && end_date ? { start_date, end_date } : null,
            pair_name: pair_name || null
          },
          sorting: { order_by, order_dir }
        });

        res.json(formatSuccess(formattedData, pagination, meta));
      } catch (error) {
        throw handleDatabaseError('query', error);
      }
    })
  );

  /**
   * GET /api/opportunities/:id
   * Get single opportunity by ID
   */
  router.get('/:id', 
    validateId(),
    asyncHandler(async (req, res) => {
      try {
        const opportunity = await repository.findById(req.params.id);

        if (!opportunity) {
          throw ApiErrors.NOT_FOUND('Opportunity', req.params.id);
        }

        const formattedData = formatOpportunityData(opportunity);
        const meta = createApiMeta(`/api/opportunities/${req.params.id}`);

        res.json(formatSuccess(formattedData, null, meta));
      } catch (error) {
        if (error.name === 'ApiError') throw error;
        throw handleDatabaseError('findById', error);
      }
    })
  );

  /**
   * GET /api/opportunities/latest
   * Get latest N opportunities
   */
  router.get('/latest', 
    validateNumericParam('limit', 1, 50),
    asyncHandler(async (req, res) => {
      try {
        const limit = req.query.limit || 10;
        const opportunities = await repository.findLatest(limit);

        const formattedData = opportunities.map(formatOpportunityData);
        const meta = createApiMeta('/api/opportunities/latest', { limit });

        res.json(formatSuccess(formattedData, null, meta));
      } catch (error) {
        throw handleDatabaseError('findLatest', error);
      }
    })
  );

  /**
   * GET /api/opportunities/top
   * Get top N opportunities by profit
   */
  router.get('/top', 
    validateNumericParam('limit', 1, 50),
    validateTimeframe,
    asyncHandler(async (req, res) => {
      try {
        const limit = req.query.limit || 10;
        const timeframe = req.query.timeframe || 'all';
        
        const opportunities = await repository.findTopProfitable(limit, timeframe);

        const formattedData = opportunities.map(formatOpportunityData);
        const meta = createApiMeta('/api/opportunities/top', { limit, timeframe });

        res.json(formatSuccess(formattedData, null, meta));
      } catch (error) {
        throw handleDatabaseError('findTopProfitable', error);
      }
    })
  );

  /**
   * GET /api/opportunities/profitable
   * Get only profitable opportunities with pagination
   */
  router.get('/profitable', 
    validateOpportunityQuery,
    asyncHandler(async (req, res) => {
      try {
        const { limit, offset } = req.query;
        const minProfitUSD = req.query.min_profit_usd || 0;
        
        const opportunities = await repository.findProfitable(1000, minProfitUSD);
        
        // Apply pagination
        const paginatedData = opportunities.slice(offset, offset + limit);
        const pagination = calculatePagination(opportunities.length, limit, offset);

        const formattedData = paginatedData.map(formatOpportunityData);
        const meta = createApiMeta('/api/opportunities/profitable', { min_profit_usd: minProfitUSD });

        res.json(formatSuccess(formattedData, pagination, meta));
      } catch (error) {
        throw handleDatabaseError('findProfitable', error);
      }
    })
  );

  /**
   * GET /api/opportunities/by-pair/:pairName
   * Get opportunities for specific trading pair
   */
  router.get('/by-pair/:pairName', 
    validateStringParam('pairName', 1, 50),
    validateOpportunityQuery,
    asyncHandler(async (req, res) => {
      try {
        const { limit, offset } = req.query;
        const pairName = req.params.pairName;
        
        const opportunities = await repository.findByPair(pairName, 1000);
        
        if (opportunities.length === 0) {
          throw ApiErrors.NOT_FOUND(`Opportunities for pair ${pairName}`);
        }

        // Apply pagination
        const paginatedData = opportunities.slice(offset, offset + limit);
        const pagination = calculatePagination(opportunities.length, limit, offset);

        const formattedData = paginatedData.map(formatOpportunityData);
        const meta = createApiMeta(`/api/opportunities/by-pair/${pairName}`, { pair_name: pairName });

        res.json(formatSuccess(formattedData, pagination, meta));
      } catch (error) {
        if (error.name === 'ApiError') throw error;
        throw handleDatabaseError('findByPair', error);
      }
    })
  );

  /**
   * GET /api/opportunities/by-scan/:scanId
   * Get all opportunities from a specific scan
   */
  router.get('/by-scan/:scanId', 
    validateStringParam('scanId', 1, 100),
    asyncHandler(async (req, res) => {
      try {
        const scanId = req.params.scanId;
        const opportunities = await repository.findByScanId(scanId);

        if (opportunities.length === 0) {
          throw ApiErrors.NOT_FOUND(`Opportunities for scan ${scanId}`);
        }

        const formattedData = opportunities.map(formatOpportunityData);
        const meta = createApiMeta(`/api/opportunities/by-scan/${scanId}`, { scan_id: scanId });

        res.json(formatSuccess(formattedData, null, meta));
      } catch (error) {
        if (error.name === 'ApiError') throw error;
        throw handleDatabaseError('findByScanId', error);
      }
    })
  );

  /**
   * GET /api/opportunities/count
   * Get count of opportunities with optional filtering
   */
  router.get('/count',
    asyncHandler(async (req, res) => {
      try {
        const { type, profitable } = req.query;
        
        let count = 0;
        
        if (type && profitable !== undefined) {
          const opportunities = await repository.findByType(type, 10000);
          count = profitable === 'true' 
            ? opportunities.filter(o => o.is_profitable).length
            : opportunities.filter(o => !o.is_profitable).length;
        } else if (type) {
          count = (await repository.findByType(type, 10000)).length;
        } else if (profitable === 'true') {
          count = await repository.countProfitable();
        } else if (profitable === 'false') {
          count = (await repository.count()) - (await repository.countProfitable());
        } else {
          count = await repository.count();
        }

        const data = {
          count,
          filters: {
            type: type || null,
            profitable: profitable !== undefined ? (profitable === 'true') : null
          }
        };

        const meta = createApiMeta('/api/opportunities/count', req.query);
        res.json(formatSuccess(data, null, meta));
      } catch (error) {
        throw handleDatabaseError('count', error);
      }
    })
  );

  /**
   * GET /api/opportunities/search
   * Search opportunities with advanced filtering
   */
  router.get('/search',
    validateOpportunityQuery,
    validateNumericParam('min_profit', null, null, true),
    validateNumericParam('max_profit', null, null, true),
    validateNumericParam('min_gas_price', null, null, true),
    validateNumericParam('max_gas_price', null, null, true),
    asyncHandler(async (req, res) => {
      try {
        const { 
          limit, 
          offset, 
          type, 
          profitable,
          min_profit,
          max_profit,
          min_gas_price,
          max_gas_price,
          order_by,
          order_dir
        } = req.query;

        // Start with base query
        let opportunities = await repository.findAll({ limit: 5000, offset: 0 });

        // Apply filters
        if (type) {
          opportunities = opportunities.filter(o => o.type === type);
        }

        if (profitable !== undefined) {
          opportunities = opportunities.filter(o => o.is_profitable === profitable);
        }

        if (min_profit !== undefined) {
          opportunities = opportunities.filter(o => o.net_profit_usd >= min_profit);
        }

        if (max_profit !== undefined) {
          opportunities = opportunities.filter(o => o.net_profit_usd <= max_profit);
        }

        if (min_gas_price !== undefined) {
          opportunities = opportunities.filter(o => o.gas_price_gwei >= min_gas_price);
        }

        if (max_gas_price !== undefined) {
          opportunities = opportunities.filter(o => o.gas_price_gwei <= max_gas_price);
        }

        // Apply sorting
        opportunities.sort((a, b) => {
          const field = order_by || 'timestamp';
          const direction = order_dir === 'ASC' ? 1 : -1;
          
          let aVal = a[field];
          let bVal = b[field];
          
          if (field.includes('_usd') || field.includes('percent') || field.includes('gwei')) {
            aVal = parseFloat(aVal) || 0;
            bVal = parseFloat(bVal) || 0;
          } else if (field === 'timestamp' || field === 'created_at') {
            aVal = new Date(aVal);
            bVal = new Date(bVal);
          }
          
          if (aVal < bVal) return -1 * direction;
          if (aVal > bVal) return 1 * direction;
          return 0;
        });

        // Apply pagination
        const total = opportunities.length;
        const paginatedData = opportunities.slice(offset, offset + limit);
        const pagination = calculatePagination(total, limit, offset);

        const formattedData = paginatedData.map(formatOpportunityData);
        const meta = createApiMeta('/api/opportunities/search', {
          filters: {
            type, profitable, min_profit, max_profit, min_gas_price, max_gas_price
          },
          results_found: total
        });

        res.json(formatSuccess(formattedData, pagination, meta));
      } catch (error) {
        throw handleDatabaseError('search', error);
      }
    })
  );

  return router;
}

module.exports = createOpportunityRoutes;