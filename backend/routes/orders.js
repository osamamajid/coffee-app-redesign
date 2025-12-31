// Orders API Routes
// Advanced order management with PostgreSQL integration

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

// Middleware to extract user ID
const extractUserId = (req, res, next) => {
  req.userId = req.headers['x-user-id'] || '00000000-0000-0000-0000-000000000000';
  next();
};

// GET /api/orders - Get user orders
router.get('/', extractUserId, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
  query('status').optional().isIn(['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled']),
  query('order_type').optional().isIn(['dine-in', 'takeaway', 'delivery'])
], handleValidationErrors, async (req, res) => {
  try {
    const { userId } = req;
    const { 
      page = 1, 
      limit = 10, 
      status, 
      order_type 
    } = req.query;

    const offset = (page - 1) * limit;

    let query = `
      SELECT 
        o.*,
        json_agg(
          json_build_object(
            'id', oi.id,
            'quantity', oi.quantity,
            'unit_price', oi.unit_price,
            'total_price', oi.total_price,
            'product', json_build_object(
              'id', p.id,
              'name', p.name,
              'image_path', p.image_path
            )
          )
        ) as order_items
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN products p ON oi.product_id = p.id
      WHERE o.user_id = $1
    `;

    const params = [userId];
    let paramCount = 1;

    // Add filters
    if (status) {
      paramCount++;
      query += ` AND o.status = $${paramCount}`;
      params.push(status);
    }

    if (order_type) {
      paramCount++;
      query += ` AND o.order_type = $${paramCount}`;
      params.push(order_type);
    }

    query += `
      GROUP BY o.id
      ORDER BY o.order_date DESC
      LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
    `;

    params.push(limit, offset);

    const result = await database.query(query, params);

    // Get total count for pagination
    let countQuery = 'SELECT COUNT(*) as total FROM orders WHERE user_id = $1';
    const countParams = [userId];
    
    if (status) {
      countQuery += ' AND status = $2';
      countParams.push(status);
    }
    
    if (order_type) {
      countQuery += status ? ' AND order_type = $3' : ' AND order_type = $2';
      countParams.push(order_type);
    }

    const countResult = await database.query(countQuery, countParams);
    const totalOrders = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(totalOrders / limit);

    res.json({
      success: true,
      data: {
        orders: result.rows,
        pagination: {
          current_page: page,
          total_pages: totalPages,
          total_orders: totalOrders,
          orders_per_page: limit
        }
      }
    });

  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch orders',
      message: error.message
    });
  }
});

// GET /api/orders/:id - Get single order
router.get('/:id', extractUserId, [
  param('id').isUUID().withMessage('Order ID must be a valid UUID')
], handleValidationErrors, async (req, res) => {
  try {
    const { userId } = req;
    const { id } = req.params;

    const query = `
      SELECT 
        o.*,
        json_agg(
          json_build_object(
            'id', oi.id,
            'quantity', oi.quantity,
            'unit_price', oi.unit_price,
            'total_price', oi.total_price,
            'customizations', oi.customizations,
            'notes', oi.notes,
            'product', json_build_object(
              'id', p.id,
              'name', p.name,
              'description', p.description,
              'image_path', p.image_path,
              'preparation_time', p.preparation_time
            ),
            'variant', CASE 
              WHEN pv.id IS NOT NULL THEN json_build_object(
                'id', pv.id,
                'name', pv.name,
                'price_modifier', pv.price_modifier
              )
              ELSE NULL
            END
          )
        ) as order_items
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN products p ON oi.product_id = p.id
      LEFT JOIN product_variants pv ON oi.variant_id = pv.id
      WHERE o.id = $1 AND o.user_id = $2
      GROUP BY o.id
    `;

    const result = await database.query(query, [id, userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch order',
      message: error.message
    });
  }
});

// POST /api/orders - Create new order
router.post('/', extractUserId, [
  body('order_type').isIn(['dine-in', 'takeaway', 'delivery']).withMessage('Invalid order type'),
  body('customer_name').optional().isLength({ max: 200 }).withMessage('Customer name must be less than 200 characters'),
  body('customer_phone').optional().isLength({ max: 20 }).withMessage('Customer phone must be less than 20 characters'),
  body('customer_email').optional().isEmail().withMessage('Invalid email format'),
  body('delivery_address').optional().isLength({ max: 500 }).withMessage('Delivery address must be less than 500 characters'),
  body('special_instructions').optional().isLength({ max: 1000 }).withMessage('Special instructions must be less than 1000 characters'),
  body('items').isArray({ min: 1 }).withMessage('Order must contain at least one item'),
  body('items.*.product_id').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  body('items.*.quantity').isInt({ min: 1, max: 50 }).withMessage('Quantity must be between 1 and 50'),
  body('items.*.variant_id').optional().isInt({ min: 1 }).withMessage('Variant ID must be a positive integer'),
  body('items.*.customizations').optional().isObject().withMessage('Customizations must be an object'),
  body('items.*.notes').optional().isLength({ max: 500 }).withMessage('Item notes must be less than 500 characters')
], handleValidationErrors, async (req, res) => {
  try {
    const { userId } = req;
    const { 
      order_type, 
      customer_name, 
      customer_phone, 
      customer_email,
      delivery_address,
      special_instructions,
      items 
    } = req.body;

    // Validate cart items and calculate totals
    let subtotal = 0;
    const validatedItems = [];

    for (const item of items) {
      const { product_id, quantity, variant_id, customizations, notes } = item;

      // Get product details
      const productQuery = `
        SELECT 
          p.*,
          pv.price_modifier
        FROM products p
        LEFT JOIN product_variants pv ON pv.id = $2 AND pv.product_id = p.id
        WHERE p.id = $1 AND p.is_available = true
      `;

      const productResult = await database.query(productQuery, [product_id, variant_id]);

      if (productResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: `Product with ID ${product_id} not found or not available`
        });
      }

      const product = productResult.rows[0];
      
      // Check stock
      if (product.stock_quantity < quantity) {
        return res.status(400).json({
          success: false,
          error: `Insufficient stock for ${product.name}. Available: ${product.stock_quantity}`
        });
      }

      const unitPrice = parseFloat(product.price) + parseFloat(product.price_modifier || 0);
      const totalPrice = unitPrice * quantity;

      validatedItems.push({
        product_id,
        variant_id,
        quantity,
        unit_price: unitPrice,
        total_price: totalPrice,
        customizations,
        notes
      });

      subtotal += totalPrice;
    }

    // Calculate tax (8% tax rate)
    const taxRate = 0.08;
    const taxAmount = subtotal * taxRate;
    const totalAmount = subtotal + taxAmount;

    // Create order in transaction
    const order = await database.transaction(async (client) => {
      // Create order
      const orderQuery = `
        INSERT INTO orders (
          user_id, order_type, customer_name, customer_phone, customer_email,
          delivery_address, special_instructions, subtotal, tax_amount, total_amount,
          payment_method, payment_status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *
      `;

      const orderResult = await client.query(orderQuery, [
        userId, order_type, customer_name, customer_phone, customer_email,
        delivery_address, special_instructions, subtotal, taxAmount, totalAmount,
        'cash', 'pending'
      ]);

      const createdOrder = orderResult.rows[0];

      // Create order items
      for (const item of validatedItems) {
        const itemQuery = `
          INSERT INTO order_items (
            order_id, product_id, variant_id, quantity, unit_price, total_price,
            customizations, notes
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `;

        await client.query(itemQuery, [
          createdOrder.id, item.product_id, item.variant_id, item.quantity,
          item.unit_price, item.total_price, item.customizations, item.notes
        ]);

        // Update product stock
        const stockUpdateQuery = `
          UPDATE products 
          SET stock_quantity = stock_quantity - $1, updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `;

        await client.query(stockUpdateQuery, [item.quantity, item.product_id]);

        // Record inventory transaction
        const inventoryQuery = `
          INSERT INTO inventory_transactions (
            product_id, transaction_type, quantity_change, previous_quantity, new_quantity, reference_id
          ) VALUES ($1, 'sale', $2, $3, $4, $5)
        `;

        const productQuery = 'SELECT stock_quantity FROM products WHERE id = $1';
        const productResult = await client.query(productQuery, [item.product_id]);
        const previousQuantity = productResult.rows[0].stock_quantity + item.quantity;
        const newQuantity = previousQuantity - item.quantity;

        await client.query(inventoryQuery, [
          item.product_id, -item.quantity, previousQuantity, newQuantity, createdOrder.id
        ]);
      }

      // Clear user's cart
      await client.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);

      return createdOrder;
    });

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: order
    });

  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create order',
      message: error.message
    });
  }
});

// PUT /api/orders/:id/status - Update order status (for admin/ staff)
router.put('/:id/status', [
  param('id').isUUID().withMessage('Order ID must be a valid UUID'),
  body('status').isIn(['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled']).withMessage('Invalid status'),
  body('notes').optional().isLength({ max: 1000 }).withMessage('Notes must be less than 1000 characters')
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    // Check if order exists
    const orderCheck = await database.query(
      'SELECT id, status FROM orders WHERE id = $1',
      [id]
    );

    if (orderCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }

    const currentStatus = orderCheck.rows[0].status;

    // Validate status transition
    const validTransitions = {
      'pending': ['confirmed', 'cancelled'],
      'confirmed': ['preparing', 'cancelled'],
      'preparing': ['ready', 'cancelled'],
      'ready': ['completed'],
      'completed': [],
      'cancelled': []
    };

    if (!validTransitions[currentStatus].includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Cannot change status from ${currentStatus} to ${status}`,
        valid_next_statuses: validTransitions[currentStatus]
      });
    }

    // Build update query
    const updateFields = ['status = $1'];
    const updateValues = [status];
    let paramCount = 1;

    // Set completion time if status is completed
    if (status === 'completed') {
      paramCount++;
      updateFields.push(`completed_time = $${paramCount}`);
      updateValues.push(new Date());
    }

    if (notes) {
      paramCount++;
      updateFields.push(`notes = $${paramCount}`);
      updateValues.push(notes);
    }

    paramCount++;
    updateValues.push(id);

    const updateQuery = `
      UPDATE orders 
      SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await database.query(updateQuery, updateValues);

    res.json({
      success: true,
      message: 'Order status updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update order status',
      message: error.message
    });
  }
});

// POST /api/orders/:id/pay - Process payment
router.post('/:id/pay', [
  param('id').isUUID().withMessage('Order ID must be a valid UUID'),
  body('payment_method').isIn(['cash', 'card', 'digital_wallet']).withMessage('Invalid payment method'),
  body('payment_reference').optional().isLength({ max: 255 }).withMessage('Payment reference must be less than 255 characters')
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { payment_method, payment_reference } = req.body;

    // Check if order exists and is payable
    const orderCheck = await database.query(
      'SELECT id, status, payment_status FROM orders WHERE id = $1',
      [id]
    );

    if (orderCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }

    const order = orderCheck.rows[0];

    if (order.payment_status === 'paid') {
      return res.status(400).json({
        success: false,
        error: 'Order is already paid'
      });
    }

    if (!['pending', 'confirmed'].includes(order.status)) {
      return res.status(400).json({
        success: false,
        error: 'Cannot process payment for orders in this status'
      });
    }

    // Process payment (in real app, integrate with payment gateway)
    const paymentStatus = 'paid'; // Simulate successful payment

    const updateQuery = `
      UPDATE orders 
      SET payment_status = $1, payment_method = $2, payment_reference = $3, updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *
    `;

    const result = await database.query(updateQuery, [paymentStatus, payment_method, payment_reference, id]);

    res.json({
      success: true,
      message: 'Payment processed successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error processing payment:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process payment',
      message: error.message
    });
  }
});

module.exports = router;