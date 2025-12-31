// Cart API Routes
// Advanced cart management with PostgreSQL integration

const express = require('express');
const router = express.Router();
const database = require('../database/connection');
const { body, param, query, validationResult } = require('express-validator');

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

// Middleware to extract user ID (for future authentication)
const extractUserId = (req, res, next) => {
  // For now, use a default user ID or extract from token
  // In production, this would extract from JWT token
  req.userId = req.headers['x-user-id'] || '00000000-0000-0000-0000-000000000000';
  next();
};

// GET /api/cart - Get user's cart
router.get('/', extractUserId, async (req, res) => {
  try {
    const { userId } = req;

    const query = `
      SELECT 
        ci.id,
        ci.quantity,
        ci.created_at,
        ci.updated_at,
        p.id as product_id,
        p.name,
        p.description,
        p.price,
        p.image_path,
        p.is_available,
        p.preparation_time,
        c.name as category_name,
        pv.id as variant_id,
        pv.name as variant_name,
        pv.price_modifier,
        (p.price + COALESCE(pv.price_modifier, 0)) * ci.quantity as total_price
      FROM cart_items ci
      JOIN products p ON ci.product_id = p.id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_variants pv ON ci.variant_id = pv.id
      WHERE ci.user_id = $1 AND p.is_available = true
      ORDER BY ci.created_at DESC
    `;

    const result = await database.query(query, [userId]);

    // Calculate cart summary
    const cartSummary = {
      total_items: result.rows.length,
      subtotal: result.rows.reduce((sum, item) => sum + parseFloat(item.total_price), 0),
      item_count: result.rows.reduce((sum, item) => sum + item.quantity, 0)
    };

    res.json({
      success: true,
      data: {
        cart_items: result.rows,
        summary: cartSummary
      }
    });

  } catch (error) {
    console.error('Error fetching cart:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch cart',
      message: error.message
    });
  }
});

// POST /api/cart - Add item to cart
router.post('/', [
  extractUserId,
  body('product_id').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  body('quantity').isInt({ min: 1, max: 50 }).withMessage('Quantity must be between 1 and 50'),
  body('variant_id').optional().isInt({ min: 1 }).withMessage('Variant ID must be a positive integer'),
  body('customizations').optional().isObject().withMessage('Customizations must be an object')
], handleValidationErrors, async (req, res) => {
  try {
    const { userId } = req;
    const { product_id, quantity, variant_id, customizations } = req.body;

    // Verify product exists and is available
    const productCheck = await database.query(
      'SELECT id, name, price FROM products WHERE id = $1 AND is_available = true',
      [product_id]
    );

    if (productCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Product not found or not available'
      });
    }

    const product = productCheck.rows[0];

    // If variant_id is provided, verify it belongs to the product
    let priceModifier = 0;
    if (variant_id) {
      const variantCheck = await database.query(
        'SELECT price_modifier FROM product_variants WHERE id = $1 AND product_id = $2',
        [variant_id, product_id]
      );

      if (variantCheck.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Variant not found for this product'
        });
      }

      priceModifier = parseFloat(variantCheck.rows[0].price_modifier);
    }

    // Check if item already exists in cart
    const existingItemCheck = await database.query(
      'SELECT id, quantity FROM cart_items WHERE user_id = $1 AND product_id = $2 AND (variant_id = $3 OR (variant_id IS NULL AND $3 IS NULL))',
      [userId, product_id, variant_id]
    );

    let result;
    if (existingItemCheck.rows.length > 0) {
      // Update existing item
      const existingItem = existingItemCheck.rows[0];
      const newQuantity = existingItem.quantity + quantity;

      const updateQuery = `
        UPDATE cart_items 
        SET quantity = $1, updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
        RETURNING *
      `;

      result = await database.query(updateQuery, [newQuantity, existingItem.id]);
    } else {
      // Add new item
      const insertQuery = `
        INSERT INTO cart_items (user_id, product_id, variant_id, quantity)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `;

      result = await database.query(insertQuery, [userId, product_id, variant_id, quantity]);
    }

    res.status(201).json({
      success: true,
      message: 'Item added to cart successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error adding to cart:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add item to cart',
      message: error.message
    });
  }
});

// PUT /api/cart/:id - Update cart item quantity
router.put('/:id', [
  extractUserId,
  param('id').isInt({ min: 1 }).withMessage('Cart item ID must be a positive integer'),
  body('quantity').isInt({ min: 0, max: 50 }).withMessage('Quantity must be between 0 and 50')
], handleValidationErrors, async (req, res) => {
  try {
    const { userId } = req;
    const { id } = req.params;
    const { quantity } = req.body;

    if (quantity === 0) {
      // Remove item if quantity is 0
      const deleteQuery = 'DELETE FROM cart_items WHERE id = $1 AND user_id = $2 RETURNING *';
      const result = await database.query(deleteQuery, [id, userId]);

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Cart item not found'
        });
      }

      return res.json({
        success: true,
        message: 'Item removed from cart',
        data: result.rows[0]
      });
    }

    // Update quantity
    const updateQuery = `
      UPDATE cart_items 
      SET quantity = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2 AND user_id = $3
      RETURNING *
    `;

    const result = await database.query(updateQuery, [quantity, id, userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Cart item not found'
      });
    }

    res.json({
      success: true,
      message: 'Cart item updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating cart item:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update cart item',
      message: error.message
    });
  }
});

// DELETE /api/cart/:id - Remove specific item from cart
router.delete('/:id', [
  extractUserId,
  param('id').isInt({ min: 1 }).withMessage('Cart item ID must be a positive integer')
], handleValidationErrors, async (req, res) => {
  try {
    const { userId } = req;
    const { id } = req.params;

    const deleteQuery = 'DELETE FROM cart_items WHERE id = $1 AND user_id = $2 RETURNING *';
    const result = await database.query(deleteQuery, [id, userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Cart item not found'
      });
    }

    res.json({
      success: true,
      message: 'Item removed from cart successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error removing cart item:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to remove cart item',
      message: error.message
    });
  }
});

// DELETE /api/cart - Clear entire cart
router.delete('/', extractUserId, async (req, res) => {
  try {
    const { userId } = req;

    const deleteQuery = 'DELETE FROM cart_items WHERE user_id = $1 RETURNING *';
    const result = await database.query(deleteQuery, [userId]);

    res.json({
      success: true,
      message: 'Cart cleared successfully',
      data: {
        deleted_items: result.rows.length
      }
    });

  } catch (error) {
    console.error('Error clearing cart:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear cart',
      message: error.message
    });
  }
});

// POST /api/cart/validate - Validate cart items
router.post('/validate', extractUserId, async (req, res) => {
  try {
    const { userId } = req;

    const query = `
      SELECT 
        ci.id,
        ci.quantity,
        p.id as product_id,
        p.name,
        p.price,
        p.is_available,
        p.stock_quantity,
        pv.price_modifier,
        (p.price + COALESCE(pv.price_modifier, 0)) * ci.quantity as total_price,
        CASE 
          WHEN NOT p.is_available THEN 'Product not available'
          WHEN p.stock_quantity < ci.quantity THEN 'Insufficient stock'
          WHEN pv.id IS NOT NULL AND pv.product_id != p.id THEN 'Invalid variant'
          ELSE NULL
        END as validation_error
      FROM cart_items ci
      JOIN products p ON ci.product_id = p.id
      LEFT JOIN product_variants pv ON ci.variant_id = pv.id
      WHERE ci.user_id = $1
    `;

    const result = await database.query(query, [userId]);

    const validItems = result.rows.filter(item => !item.validation_error);
    const invalidItems = result.rows.filter(item => item.validation_error);

    const summary = {
      total_items: result.rows.length,
      valid_items: validItems.length,
      invalid_items: invalidItems.length,
      subtotal: validItems.reduce((sum, item) => sum + parseFloat(item.total_price), 0)
    };

    res.json({
      success: true,
      data: {
        valid_items: validItems,
        invalid_items: invalidItems,
        summary: summary,
        is_valid: invalidItems.length === 0
      }
    });

  } catch (error) {
    console.error('Error validating cart:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to validate cart',
      message: error.message
    });
  }
});

// GET /api/cart/summary - Get cart summary only
router.get('/summary', extractUserId, async (req, res) => {
  try {
    const { userId } = req;

    const query = `
      SELECT 
        COUNT(*) as total_items,
        SUM(ci.quantity) as total_quantity,
        SUM((p.price + COALESCE(pv.price_modifier, 0)) * ci.quantity) as subtotal
      FROM cart_items ci
      JOIN products p ON ci.product_id = p.id
      LEFT JOIN product_variants pv ON ci.variant_id = pv.id
      WHERE ci.user_id = $1 AND p.is_available = true
    `;

    const result = await database.query(query, [userId]);

    const summary = result.rows[0] || {
      total_items: 0,
      total_quantity: 0,
      subtotal: 0
    };

    // Convert string numbers to floats
    summary.subtotal = parseFloat(summary.subtotal) || 0;
    summary.total_quantity = parseInt(summary.total_quantity) || 0;
    summary.total_items = parseInt(summary.total_items) || 0;

    res.json({
      success: true,
      data: summary
    });

  } catch (error) {
    console.error('Error fetching cart summary:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch cart summary',
      message: error.message
    });
  }
});

module.exports = router;