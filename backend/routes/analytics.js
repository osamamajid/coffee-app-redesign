// Analytics API Routes
// Business intelligence and reporting with PostgreSQL

const express = require('express');
const router = express.Router();
const database = require('../database/connection');
const { query, validationResult } = require('express-validator');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

// GET /api/analytics/dashboard - Dashboard statistics
router.get('/dashboard', [
  query('period').optional().isIn(['today', 'week', 'month', 'year']).withMessage('Invalid period'),
  query('start_date').optional().isISO8601().withMessage('Invalid start date'),
  query('end_date').optional().isISO8601().withMessage('Invalid end date')
], handleValidationErrors, async (req, res) => {
  try {
    const { period = 'today', start_date, end_date } = req.query;

    // Calculate date range
    let dateFilter = '';
    let params = [];
    
    if (start_date && end_date) {
      dateFilter = 'AND o.order_date BETWEEN $1 AND $2';
      params = [start_date, end_date];
    } else {
      switch (period) {
        case 'today':
          dateFilter = 'AND DATE(o.order_date) = CURRENT_DATE';
          break;
        case 'week':
          dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'7 days\'';
          break;
        case 'month':
          dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'30 days\'';
          break;
        case 'year':
          dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'365 days\'';
          break;
      }
    }

    // Main dashboard stats
    const dashboardQuery = `
      SELECT 
        COUNT(DISTINCT o.id) as total_orders,
        COUNT(DISTINCT o.user_id) as total_customers,
        SUM(o.total_amount) as total_revenue,
        AVG(o.total_amount) as average_order_value,
        SUM(CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END) as completed_orders,
        SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders
      FROM orders o
      WHERE o.payment_status = 'paid' ${dateFilter}
    `;

    const dashboardResult = await database.query(dashboardQuery, params);

    // Top selling products
    const topProductsQuery = `
      SELECT 
        p.id,
        p.name,
        p.price,
        p.image_path,
        SUM(oi.quantity) as total_sold,
        SUM(oi.total_price) as total_revenue,
        COUNT(DISTINCT oi.order_id) as order_count
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.payment_status = 'paid' ${dateFilter}
      GROUP BY p.id, p.name, p.price, p.image_path
      ORDER BY total_sold DESC
      LIMIT 10
    `;

    const topProductsResult = await database.query(topProductsQuery, params);

    // Sales by hour (for today)
    let salesByHourQuery = '';
    let salesByHourParams = params;
    
    if (period === 'today' || (!start_date && !end_date)) {
      salesByHourQuery = `
        SELECT 
          EXTRACT(HOUR FROM o.order_date) as hour,
          COUNT(*) as order_count,
          SUM(o.total_amount) as revenue
        FROM orders o
        WHERE o.payment_status = 'paid' 
          AND DATE(o.order_date) = CURRENT_DATE
        GROUP BY EXTRACT(HOUR FROM o.order_date)
        ORDER BY hour
      `;
    } else {
      salesByHourQuery = `
        SELECT 
          DATE(o.order_date) as date,
          COUNT(*) as order_count,
          SUM(o.total_amount) as revenue
        FROM orders o
        WHERE o.payment_status = 'paid' ${dateFilter}
        GROUP BY DATE(o.order_date)
        ORDER BY date
      `;
    }

    const salesByHourResult = await database.query(salesByHourQuery, salesByHourParams);

    // Payment method breakdown
    const paymentMethodsQuery = `
      SELECT 
        o.payment_method,
        COUNT(*) as order_count,
        SUM(o.total_amount) as total_amount,
        AVG(o.total_amount) as average_amount
      FROM orders o
      WHERE o.payment_status = 'paid' ${dateFilter}
      GROUP BY o.payment_method
      ORDER BY total_amount DESC
    `;

    const paymentMethodsResult = await database.query(paymentMethodsQuery, params);

    // Recent orders
    const recentOrdersQuery = `
      SELECT 
        o.id,
        o.order_number,
        o.order_date,
        o.total_amount,
        o.status,
        o.payment_method,
        COALESCE(u.first_name, o.customer_name) as customer_name
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      WHERE o.payment_status = 'paid' ${dateFilter}
      ORDER BY o.order_date DESC
      LIMIT 10
    `;

    const recentOrdersResult = await database.query(recentOrdersQuery, params);

    const dashboardData = dashboardResult.rows[0];

    res.json({
      success: true,
      data: {
        summary: {
          total_orders: parseInt(dashboardData.total_orders) || 0,
          total_customers: parseInt(dashboardData.total_customers) || 0,
          total_revenue: parseFloat(dashboardData.total_revenue) || 0,
          average_order_value: parseFloat(dashboardData.average_order_value) || 0,
          completed_orders: parseInt(dashboardData.completed_orders) || 0,
          cancelled_orders: parseInt(dashboardData.cancelled_orders) || 0
        },
        top_products: topProductsResult.rows,
        sales_timeline: salesByHourResult.rows,
        payment_methods: paymentMethodsResult.rows,
        recent_orders: recentOrdersResult.rows,
        period: period,
        date_range: {
          start_date: start_date,
          end_date: end_date
        }
      }
    });

  } catch (error) {
    console.error('Error fetching dashboard analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch dashboard analytics',
      message: error.message
    });
  }
});

// GET /api/analytics/sales - Detailed sales analytics
router.get('/sales', [
  query('start_date').optional().isISO8601().withMessage('Invalid start date'),
  query('end_date').optional().isISO8601().withMessage('Invalid end date'),
  query('group_by').optional().isIn(['day', 'week', 'month']).withMessage('Invalid group_by parameter'),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
], handleValidationErrors, async (req, res) => {
  try {
    const { start_date, end_date, group_by = 'day', limit = 30 } = req.query;

    let dateFilter = '';
    let groupClause = '';
    let params = [];

    if (start_date && end_date) {
      dateFilter = 'WHERE o.order_date BETWEEN $1 AND $2';
      params = [start_date, end_date];
    } else {
      dateFilter = 'WHERE o.order_date >= CURRENT_DATE - INTERVAL \'30 days\'';
    }

    switch (group_by) {
      case 'day':
        groupClause = 'DATE(o.order_date) as period';
        break;
      case 'week':
        groupClause = 'DATE_TRUNC(\'week\', o.order_date) as period';
        break;
      case 'month':
        groupClause = 'DATE_TRUNC(\'month\', o.order_date) as period';
        break;
    }

    const salesQuery = `
      SELECT 
        ${groupClause},
        COUNT(DISTINCT o.id) as order_count,
        COUNT(DISTINCT o.user_id) as customer_count,
        SUM(o.total_amount) as total_revenue,
        AVG(o.total_amount) as average_order_value,
        SUM(CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END) as completed_orders,
        SUM(CASE WHEN o.status = \'cancelled\' THEN 1 ELSE 0 END) as cancelled_orders
      FROM orders o
      ${dateFilter}
      GROUP BY ${groupClause}
      ORDER BY period DESC
      LIMIT $${params.length + 1}
    `;

    params.push(limit);

    const result = await database.query(salesQuery, params);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching sales analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch sales analytics',
      message: error.message
    });
  }
});

// GET /api/analytics/products - Product analytics
router.get('/products', [
  query('period').optional().isIn(['today', 'week', 'month', 'year']).withMessage('Invalid period'),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
], handleValidationErrors, async (req, res) => {
  try {
    const { period = 'month', limit = 20 } = req.query;

    let dateFilter = '';
    switch (period) {
      case 'today':
        dateFilter = 'AND DATE(o.order_date) = CURRENT_DATE';
        break;
      case 'week':
        dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'7 days\'';
        break;
      case 'month':
        dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'30 days\'';
        break;
      case 'year':
        dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'365 days\'';
        break;
    }

    // Top selling products
    const topProductsQuery = `
      SELECT 
        p.id,
        p.name,
        p.price,
        p.category_id,
        c.name as category_name,
        p.image_path,
        SUM(oi.quantity) as total_sold,
        SUM(oi.total_price) as total_revenue,
        COUNT(DISTINCT oi.order_id) as order_count,
        AVG(oi.unit_price) as average_selling_price,
        COALESCE(AVG(pr.rating), 0) as average_rating,
        COUNT(pr.id) as review_count
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
      JOIN orders o ON oi.order_id = o.id
      WHERE o.payment_status = 'paid' ${dateFilter}
      GROUP BY p.id, p.name, p.price, p.category_id, c.name, p.image_path
      ORDER BY total_sold DESC
      LIMIT $1
    `;

    const result = await database.query(topProductsQuery, [limit]);

    // Product performance metrics
    const performanceQuery = `
      SELECT 
        p.id,
        p.name,
        p.stock_quantity,
        p.min_stock_level,
        CASE 
          WHEN p.stock_quantity <= p.min_stock_level THEN 'low_stock'
          WHEN p.stock_quantity = 0 THEN 'out_of_stock'
          ELSE 'in_stock'
        END as stock_status,
        COUNT(DISTINCT oi.order_id) as total_orders,
        SUM(oi.quantity) as total_sold,
        AVG(oi.unit_price) as average_price,
        COALESCE(AVG(pr.rating), 0) as average_rating
      FROM products p
      LEFT JOIN order_items oi ON p.id = oi.product_id
      LEFT JOIN orders o ON oi.order_id = o.id AND o.payment_status = 'paid'
      LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
      GROUP BY p.id, p.name, p.stock_quantity, p.min_stock_level
      ORDER BY total_orders DESC NULLS LAST
    `;

    const performanceResult = await database.query(performanceQuery);

    res.json({
      success: true,
      data: {
        top_selling: result.rows,
        product_performance: performanceResult.rows,
        period: period,
        limit: limit
      }
    });

  } catch (error) {
    console.error('Error fetching product analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch product analytics',
      message: error.message
    });
  }
});

// GET /api/analytics/customers - Customer analytics
router.get('/customers', [
  query('period').optional().isIn(['today', 'week', 'month', 'year']).withMessage('Invalid period'),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
], handleValidationErrors, async (req, res) => {
  try {
    const { period = 'month', limit = 20 } = req.query;

    let dateFilter = '';
    switch (period) {
      case 'today':
        dateFilter = 'AND DATE(o.order_date) = CURRENT_DATE';
        break;
      case 'week':
        dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'7 days\'';
        break;
      case 'month':
        dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'30 days\'';
        break;
      case 'year':
        dateFilter = 'AND o.order_date >= CURRENT_DATE - INTERVAL \'365 days\'';
        break;
    }

    // Top customers
    const topCustomersQuery = `
      SELECT 
        u.id,
        u.first_name,
        u.last_name,
        u.email,
        u.loyalty_points,
        COUNT(DISTINCT o.id) as order_count,
        SUM(o.total_amount) as total_spent,
        AVG(o.total_amount) as average_order_value,
        MIN(o.order_date) as first_order_date,
        MAX(o.order_date) as last_order_date
      FROM users u
      JOIN orders o ON u.id = o.user_id
      WHERE o.payment_status = 'paid' ${dateFilter}
      GROUP BY u.id, u.first_name, u.last_name, u.email, u.loyalty_points
      ORDER BY total_spent DESC
      LIMIT $1
    `;

    const result = await database.query(topCustomersQuery, [limit]);

    // Customer summary statistics
    const customerStatsQuery = `
      SELECT 
        COUNT(DISTINCT u.id) as total_customers,
        COUNT(DISTINCT CASE WHEN o.order_date >= CURRENT_DATE - INTERVAL \'30 days\' THEN u.id END) as active_customers_30d,
        COUNT(DISTINCT CASE WHEN DATE(o.order_date) = CURRENT_DATE THEN u.id END) as active_customers_today,
        AVG(customer_stats.order_count) as average_orders_per_customer,
        AVG(customer_stats.total_spent) as average_customer_value
      FROM users u
      LEFT JOIN (
        SELECT 
          user_id,
          COUNT(*) as order_count,
          SUM(total_amount) as total_spent
        FROM orders
        WHERE payment_status = 'paid'
        GROUP BY user_id
      ) customer_stats ON u.id = customer_stats.user_id
    `;

    const statsResult = await database.query(customerStatsQuery);

    res.json({
      success: true,
      data: {
        top_customers: result.rows,
        summary: statsResult.rows[0],
        period: period,
        limit: limit
      }
    });

  } catch (error) {
    console.error('Error fetching customer analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch customer analytics',
      message: error.message
    });
  }
});

module.exports = router;