// Admin API Routes
// Administrative functions and system management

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

// GET /api/admin/stats - System overview statistics
router.get('/stats', handleValidationErrors, async (req, res) => {
  try {
    // Database size and connection info
    const dbStats = await database.getStats();

    // System overview
    const systemQuery = `
      SELECT 
        (SELECT COUNT(*) FROM products WHERE is_available = true) as available_products,
        (SELECT COUNT(*) FROM products WHERE is_available = false) as unavailable_products,
        (SELECT COUNT(*) FROM orders WHERE DATE(order_date) = CURRENT_DATE) as orders_today,
        (SELECT COUNT(*) FROM orders WHERE order_date >= CURRENT_DATE - INTERVAL '7 days') as orders_week,
        (SELECT COUNT(*) FROM users WHERE created_at >= CURRENT_DATE - INTERVAL '30 days') as new_users_month,
        (SELECT SUM(total_amount) FROM orders WHERE DATE(order_date) = CURRENT_DATE AND payment_status = 'paid') as revenue_today,
        (SELECT SUM(total_amount) FROM orders WHERE order_date >= CURRENT_DATE - INTERVAL '7 days' AND payment_status = 'paid') as revenue_week
    `;

    const systemResult = await database.query(systemQuery);

    // Low stock alerts
    const lowStockQuery = `
      SELECT 
        p.id,
        p.name,
        p.stock_quantity,
        p.min_stock_level,
        c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.stock_quantity <= p.min_stock_level
      ORDER BY p.stock_quantity ASC
      LIMIT 10
    `;

    const lowStockResult = await database.query(lowStockQuery);

    // Recent system activity
    const activityQuery = `
      SELECT 
        'order' as type,
        o.id,
        o.order_number,
        o.order_date,
        o.status,
        COALESCE(u.first_name, o.customer_name) as description,
        o.total_amount as amount
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      UNION ALL
      SELECT 
        'product' as type,
        p.id::text,
        p.name,
        p.updated_at as order_date,
        CASE WHEN p.is_available THEN 'available' ELSE 'unavailable' END as status,
        'Product updated' as description,
        NULL as amount
      FROM products p
      WHERE p.updated_at >= CURRENT_DATE - INTERVAL '24 hours'
      ORDER BY order_date DESC
      LIMIT 20
    `;

    const activityResult = await database.query(activityQuery);

    const systemData = systemResult.rows[0];

    res.json({
      success: true,
      data: {
        database: dbStats,
        system: {
          available_products: parseInt(systemData.available_products) || 0,
          unavailable_products: parseInt(systemData.unavailable_products) || 0,
          orders_today: parseInt(systemData.orders_today) || 0,
          orders_week: parseInt(systemData.orders_week) || 0,
          new_users_month: parseInt(systemData.new_users_month) || 0,
          revenue_today: parseFloat(systemData.revenue_today) || 0,
          revenue_week: parseFloat(systemData.revenue_week) || 0
        },
        alerts: {
          low_stock: lowStockResult.rows
        },
        recent_activity: activityResult.rows
      }
    });

  } catch (error) {
    console.error('Error fetching admin stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch admin statistics',
      message: error.message
    });
  }
});

// GET /api/admin/inventory - Inventory management
router.get('/inventory', [
  query('low_stock_only').optional().isBoolean().toBoolean(),
  query('out_of_stock_only').optional().isBoolean().toBoolean()
], handleValidationErrors, async (req, res) => {
  try {
    const { low_stock_only = false, out_of_stock_only = false } = req.query;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (low_stock_only) {
      whereClause += ' AND p.stock_quantity <= p.min_stock_level AND p.stock_quantity > 0';
    } else if (out_of_stock_only) {
      whereClause += ' AND p.stock_quantity = 0';
    }

    const inventoryQuery = `
      SELECT 
        p.id,
        p.name,
        p.stock_quantity,
        p.min_stock_level,
        p.cost_price,
        p.price,
        (p.price - COALESCE(p.cost_price, 0)) as profit_margin,
        c.name as category_name,
        CASE 
          WHEN p.stock_quantity = 0 THEN 'out_of_stock'
          WHEN p.stock_quantity <= p.min_stock_level THEN 'low_stock'
          ELSE 'in_stock'
        END as stock_status,
        COALESCE(SUM(oi.quantity), 0) as total_sold,
        COALESCE(AVG(pr.rating), 0) as average_rating
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN order_items oi ON p.id = oi.product_id
      LEFT JOIN orders o ON oi.order_id = o.id AND o.payment_status = 'paid'
      LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
      ${whereClause}
      GROUP BY p.id, p.name, p.stock_quantity, p.min_stock_level, p.cost_price, p.price, c.name
      ORDER BY p.stock_quantity ASC
    `;

    const result = await database.query(inventoryQuery, params);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching inventory:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch inventory',
      message: error.message
    });
  }
});

// PUT /api/admin/inventory/:id - Update product stock
router.put('/inventory/:id', [
  query('id').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  query('stock_quantity').isInt({ min: 0 }).withMessage('Stock quantity must be a positive integer'),
  query('min_stock_level').isInt({ min: 0 }).withMessage('Minimum stock level must be a positive integer')
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { stock_quantity, min_stock_level } = req.body;

    // Check if product exists
    const productCheck = await database.query(
      'SELECT id, name, stock_quantity FROM products WHERE id = $1',
      [id]
    );

    if (productCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    const oldStock = productCheck.rows[0].stock_quantity;

    const updateQuery = `
      UPDATE products 
      SET stock_quantity = $1, min_stock_level = $2, updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
      RETURNING *
    `;

    const result = await database.query(updateQuery, [stock_quantity, min_stock_level, id]);

    // Record inventory transaction
    if (oldStock !== stock_quantity) {
      const transactionQuery = `
        INSERT INTO inventory_transactions (
          product_id, transaction_type, quantity_change, previous_quantity, new_quantity
        ) VALUES ($1, 'adjustment', $2, $3, $4)
      `;

      await database.query(transactionQuery, [
        id, 
        stock_quantity - oldStock, 
        oldStock, 
        stock_quantity
      ]);
    }

    res.json({
      success: true,
      message: 'Inventory updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating inventory:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update inventory',
      message: error.message
    });
  }
});

// GET /api/admin/orders/pending - Get pending orders for staff
router.get('/orders/pending', [
  query('status').optional().isIn(['pending', 'confirmed', 'preparing', 'ready']),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
], handleValidationErrors, async (req, res) => {
  try {
    const { status, limit = 20 } = req.query;

    let whereClause = "WHERE o.status IN ('pending', 'confirmed', 'preparing', 'ready')";
    const params = [limit];

    if (status) {
      whereClause = 'WHERE o.status = $2';
      params.unshift(status);
    }

    const query = `
      SELECT 
        o.id,
        o.order_number,
        o.order_date,
        o.status,
        o.order_type,
        o.estimated_ready_time,
        COALESCE(u.first_name, o.customer_name) as customer_name,
        o.customer_phone,
        json_agg(
          json_build_object(
            'name', p.name,
            'quantity', oi.quantity,
            'notes', oi.notes
          )
        ) as items,
        o.total_amount,
        o.special_instructions
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN products p ON oi.product_id = p.id
      ${whereClause}
      GROUP BY o.id, u.first_name, o.customer_name, o.customer_phone
      ORDER BY o.order_date ASC
      LIMIT $${params.length}
    `;

    const result = await database.query(query, params);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching pending orders:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch pending orders',
      message: error.message
    });
  }
});

// GET /api/admin/users - User management
router.get('/users', [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
  query('search').optional().isString(),
  query('active_only').optional().isBoolean().toBoolean()
], handleValidationErrors, async (req, res) => {
  try {
    const { page = 1, limit = 20, search, active_only = false } = req.query;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE 1=1';
    const params = [limit, offset];

    if (search) {
      whereClause += ' AND (u.first_name ILIKE $3 OR u.last_name ILIKE $3 OR u.email ILIKE $3)';
      params.push(`%${search}%`);
    }

    if (active_only) {
      whereClause += ' AND u.is_active = true';
    }

    const usersQuery = `
      SELECT 
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        u.phone,
        u.loyalty_points,
        u.is_admin,
        u.is_active,
        u.created_at,
        COUNT(DISTINCT o.id) as total_orders,
        COALESCE(SUM(o.total_amount), 0) as total_spent,
        MAX(o.order_date) as last_order_date
      FROM users u
      LEFT JOIN orders o ON u.id = o.user_id AND o.payment_status = 'paid'
      ${whereClause}
      GROUP BY u.id, u.email, u.first_name, u.last_name, u.phone, u.loyalty_points, u.is_admin, u.is_active, u.created_at
      ORDER BY u.created_at DESC
      LIMIT $1 OFFSET $2
    `;

    const result = await database.query(usersQuery, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM users u WHERE 1=1';
    const countParams = [];

    if (search) {
      countQuery += ' AND (u.first_name ILIKE $1 OR u.last_name ILIKE $1 OR u.email ILIKE $1)';
      countParams.push(`%${search}%`);
    }

    if (active_only) {
      countQuery += ' AND u.is_active = true';
    }

    const countResult = await database.query(countQuery, countParams);
    const totalUsers = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(totalUsers / limit);

    res.json({
      success: true,
      data: {
        users: result.rows.map(user => ({
          ...user,
          total_orders: parseInt(user.total_orders) || 0,
          total_spent: parseFloat(user.total_spent) || 0
        })),
        pagination: {
          current_page: page,
          total_pages: totalPages,
          total_users: totalUsers,
          users_per_page: limit
        }
      }
    });

  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch users',
      message: error.message
    });
  }
});

// GET /api/admin/settings - Get system settings
router.get('/settings', handleValidationErrors, async (req, res) => {
  try {
    const query = `
      SELECT setting_key, setting_value, setting_type, description, is_public
      FROM system_settings
      ORDER BY setting_key
    `;

    const result = await database.query(query);

    // Group settings by category
    const settings = {};
    result.rows.forEach(setting => {
      const category = setting.setting_key.split('.')[0];
      if (!settings[category]) {
        settings[category] = [];
      }
      settings[category].push(setting);
    });

    res.json({
      success: true,
      data: settings
    });

  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch settings',
      message: error.message
    });
  }
});

// PUT /api/admin/settings/:key - Update system setting
router.put('/settings/:key', [
  query('key').isString().withMessage('Setting key is required'),
  query('value').isString().withMessage('Setting value is required'),
  query('type').optional().isIn(['string', 'number', 'boolean', 'json']).withMessage('Invalid setting type')
], handleValidationErrors, async (req, res) => {
  try {
    const { key } = req.params;
    const { value, type = 'string' } = req.body;

    // Validate value based on type
    let validatedValue = value;
    switch (type) {
      case 'number':
        validatedValue = parseFloat(value);
        if (isNaN(validatedValue)) {
          return res.status(400).json({
            success: false,
            error: 'Value must be a valid number'
          });
        }
        break;
      case 'boolean':
        validatedValue = ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
        break;
      case 'json':
        try {
          JSON.parse(value);
        } catch (e) {
          return res.status(400).json({
            success: false,
            error: 'Value must be valid JSON'
          });
        }
        break;
    }

    const updateQuery = `
      INSERT INTO system_settings (setting_key, setting_value, setting_type)
      VALUES ($1, $2, $3)
      ON CONFLICT (setting_key) 
      DO UPDATE SET setting_value = $2, setting_type = $3, updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `;

    const result = await database.query(updateQuery, [key, validatedValue, type]);

    res.json({
      success: true,
      message: 'Setting updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating setting:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update setting',
      message: error.message
    });
  }
});

module.exports = router;