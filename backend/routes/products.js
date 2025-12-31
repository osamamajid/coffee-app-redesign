// Products API Routes
// Advanced product management with PostgreSQL integration

const express = require('express');
const router = express.Router();
const database = require('../database/connection');
const { body, param, query, validationResult } = require('express-validator');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = 'uploads/products';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: function (req, file, cb) {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only image files are allowed (jpeg, jpg, png, gif, webp)'));
    }
  }
});

// Validation middleware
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

// GET /api/products - Get all products with advanced filtering
router.get('/', [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('category').optional().isString(),
  query('search').optional().isString(),
  query('minPrice').optional().isFloat({ min: 0 }).toFloat(),
  query('maxPrice').optional().isFloat({ min: 0 }).toFloat(),
  query('featured').optional().isBoolean().toBoolean(),
  query('available').optional().isBoolean().toBoolean(),
  query('sortBy').optional().isIn(['name', 'price', 'created_at', 'popularity']),
  query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('Sort order must be asc or desc')
], handleValidationErrors, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      category,
      search,
      minPrice,
      maxPrice,
      featured,
      available = true,
      sortBy = 'name',
      sortOrder = 'asc'
    } = req.query;

    const offset = (page - 1) * limit;

    // Build dynamic query
    let queryText = `
      SELECT 
        p.*,
        c.name as category_name,
        c.description as category_description,
        COALESCE(AVG(pr.rating), 0) as average_rating,
        COUNT(pr.id) as review_count,
        COUNT(DISTINCT oi.id) as order_count
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
      LEFT JOIN order_items oi ON p.id = oi.product_id
      WHERE 1=1
    `;

    const queryParams = [];
    let paramCount = 0;

    // Add filters
    if (category) {
      paramCount++;
      queryText += ` AND c.name ILIKE $${paramCount}`;
      queryParams.push(`%${category}%`);
    }

    if (search) {
      paramCount++;
      queryText += ` AND (p.name ILIKE $${paramCount} OR p.description ILIKE $${paramCount} OR p.tags && $${paramCount})`;
      queryParams.push(`%${search}%`);
    }

    if (minPrice !== undefined) {
      paramCount++;
      queryText += ` AND p.price >= $${paramCount}`;
      queryParams.push(minPrice);
    }

    if (maxPrice !== undefined) {
      paramCount++;
      queryText += ` AND p.price <= $${paramCount}`;
      queryParams.push(maxPrice);
    }

    if (featured !== undefined) {
      paramCount++;
      queryText += ` AND p.is_featured = $${paramCount}`;
      queryParams.push(featured);
    }

    if (available !== undefined) {
      paramCount++;
      queryText += ` AND p.is_available = $${paramCount}`;
      queryParams.push(available);
    }

    // Add grouping and ordering
    queryText += `
      GROUP BY p.id, c.name, c.description
      ORDER BY p.${sortBy} ${sortOrder.toUpperCase()}
      LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
    `;

    queryParams.push(limit, offset);

    // Get total count for pagination
    let countQuery = `
      SELECT COUNT(DISTINCT p.id) as total
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1=1
    `;

    const countParams = [];
    let countParamCount = 0;

    // Apply same filters to count query
    if (category) {
      countParamCount++;
      countQuery += ` AND c.name ILIKE $${countParamCount}`;
      countParams.push(`%${category}%`);
    }

    if (search) {
      countParamCount++;
      countQuery += ` AND (p.name ILIKE $${countParamCount} OR p.description ILIKE $${countParamCount})`;
      countParams.push(`%${search}%`);
    }

    if (minPrice !== undefined) {
      countParamCount++;
      countQuery += ` AND p.price >= $${countParamCount}`;
      countParams.push(minPrice);
    }

    if (maxPrice !== undefined) {
      countParamCount++;
      countQuery += ` AND p.price <= $${countParamCount}`;
      countParams.push(maxPrice);
    }

    if (featured !== undefined) {
      countParamCount++;
      countQuery += ` AND p.is_featured = $${countParamCount}`;
      countParams.push(featured);
    }

    if (available !== undefined) {
      countParamCount++;
      countQuery += ` AND p.is_available = $${countParamCount}`;
      countParams.push(available);
    }

    // Execute queries
    const [productsResult, countResult] = await Promise.all([
      database.query(queryText, queryParams),
      database.query(countQuery, countParams)
    ]);

    const totalProducts = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(totalProducts / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    res.json({
      success: true,
      data: {
        products: productsResult.rows,
        pagination: {
          current_page: page,
          total_pages: totalPages,
          total_products: totalProducts,
          products_per_page: limit,
          has_next_page: hasNextPage,
          has_prev_page: hasPrevPage,
          next_page: hasNextPage ? page + 1 : null,
          prev_page: hasPrevPage ? page - 1 : null
        },
        filters: {
          category,
          search,
          minPrice,
          maxPrice,
          featured,
          available,
          sortBy,
          sortOrder
        }
      }
    });

  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch products',
      message: error.message
    });
  }
});

// GET /api/products/:id - Get single product by ID
router.get('/:id', [
  param('id').isInt({ min: 1 }).withMessage('Product ID must be a positive integer')
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;

    const query = `
      SELECT 
        p.*,
        c.name as category_name,
        c.description as category_description,
        COALESCE(AVG(pr.rating), 0) as average_rating,
        COUNT(pr.id) as review_count,
        (
          SELECT json_agg(
            json_build_object(
              'id', pv.id,
              'name', pv.name,
              'price_modifier', pv.price_modifier,
              'is_default', pv.is_default
            )
          )
          FROM product_variants pv
          WHERE pv.product_id = p.id
          ORDER BY pv.display_order
        ) as variants,
        (
          SELECT json_agg(
            json_build_object(
              'id', pr.id,
              'rating', pr.rating,
              'review_text', pr.review_text,
              'created_at', pr.created_at,
              'is_verified_purchase', pr.is_verified_purchase
            )
          )
          FROM product_reviews pr
          WHERE pr.product_id = p.id AND pr.is_approved = true
          ORDER BY pr.created_at DESC
          LIMIT 10
        ) as recent_reviews
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
      WHERE p.id = $1
      GROUP BY p.id, c.name, c.description
    `;

    const result = await database.query(query, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    const product = result.rows[0];

    // Update view count (optional analytics)
    await database.query(
      'UPDATE products SET view_count = COALESCE(view_count, 0) + 1 WHERE id = $1',
      [id]
    );

    res.json({
      success: true,
      data: product
    });

  } catch (error) {
    console.error('Error fetching product:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch product',
      message: error.message
    });
  }
});

// POST /api/products - Create new product
router.post('/', [
  upload.single('image'),
  body('name').isLength({ min: 1, max: 255 }).withMessage('Product name is required and must be less than 255 characters'),
  body('description').optional().isLength({ max: 2000 }).withMessage('Description must be less than 2000 characters'),
  body('price').isFloat({ min: 0 }).withMessage('Price must be a positive number'),
  body('category_id').optional().isInt({ min: 1 }).withMessage('Category ID must be a positive integer'),
  body('is_available').optional().isBoolean().toBoolean(),
  body('is_featured').optional().isBoolean().toBoolean(),
  body('preparation_time').optional().isInt({ min: 1, max: 120 }).withMessage('Preparation time must be between 1 and 120 minutes'),
  body('calories').optional().isInt({ min: 0 }).withMessage('Calories must be a positive integer'),
  body('allergens').optional().isArray().withMessage('Allergens must be an array'),
  body('ingredients').optional().isArray().withMessage('Ingredients must be an array'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
  body('stock_quantity').optional().isInt({ min: 0 }).withMessage('Stock quantity must be a positive integer'),
  body('min_stock_level').optional().isInt({ min: 0 }).withMessage('Minimum stock level must be a positive integer'),
  body('cost_price').optional().isFloat({ min: 0 }).withMessage('Cost price must be a positive number')
], handleValidationErrors, async (req, res) => {
  try {
    const {
      name,
      description,
      price,
      category_id,
      is_available = true,
      is_featured = false,
      preparation_time = 15,
      calories,
      allergens,
      ingredients,
      tags,
      stock_quantity = 0,
      min_stock_level = 5,
      cost_price
    } = req.body;

    let image_path = null;
    if (req.file) {
      image_path = `/uploads/products/${req.file.filename}`;
    }

    const query = `
      INSERT INTO products (
        name, description, price, category_id, image_path, 
        is_available, is_featured, preparation_time, calories,
        allergens, ingredients, tags, stock_quantity, min_stock_level, cost_price
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *
    `;

    const values = [
      name, description, price, category_id, image_path,
      is_available, is_featured, preparation_time, calories,
      allergens, ingredients, tags, stock_quantity, min_stock_level, cost_price
    ];

    const result = await database.query(query, values);

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create product',
      message: error.message
    });
  }
});

// PUT /api/products/:id - Update product
router.put('/:id', [
  param('id').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  upload.single('image'),
  body('name').optional().isLength({ min: 1, max: 255 }).withMessage('Product name must be less than 255 characters'),
  body('description').optional().isLength({ max: 2000 }).withMessage('Description must be less than 2000 characters'),
  body('price').optional().isFloat({ min: 0 }).withMessage('Price must be a positive number'),
  body('category_id').optional().isInt({ min: 1 }).withMessage('Category ID must be a positive integer'),
  body('is_available').optional().isBoolean().toBoolean(),
  body('is_featured').optional().isBoolean().toBoolean(),
  body('preparation_time').optional().isInt({ min: 1, max: 120 }).withMessage('Preparation time must be between 1 and 120 minutes'),
  body('calories').optional().isInt({ min: 0 }).withMessage('Calories must be a positive integer'),
  body('allergens').optional().isArray().withMessage('Allergens must be an array'),
  body('ingredients').optional().isArray().withMessage('Ingredients must be an array'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
  body('stock_quantity').optional().isInt({ min: 0 }).withMessage('Stock quantity must be a positive integer'),
  body('min_stock_level').optional().isInt({ min: 0 }).withMessage('Minimum stock level must be a positive integer'),
  body('cost_price').optional().isFloat({ min: 0 }).withMessage('Cost price must be a positive number')
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };

    // Handle image upload
    if (req.file) {
      updateData.image_path = `/uploads/products/${req.file.filename}`;
      
      // Delete old image if exists
      try {
        const oldProduct = await database.query('SELECT image_path FROM products WHERE id = $1', [id]);
        if (oldProduct.rows[0]?.image_path) {
          const oldImagePath = oldProduct.rows[0].image_path.replace('/uploads/', 'uploads/');
          if (fs.existsSync(oldImagePath)) {
            fs.unlinkSync(oldImagePath);
          }
        }
      } catch (error) {
        console.warn('Could not delete old image:', error.message);
      }
    }

    // Build dynamic update query
    const fields = [];
    const values = [];
    let paramCount = 0;

    Object.keys(updateData).forEach(key => {
      if (updateData[key] !== undefined) {
        paramCount++;
        fields.push(`${key} = $${paramCount}`);
        values.push(updateData[key]);
      }
    });

    if (fields.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No fields to update'
      });
    }

    paramCount++;
    values.push(id);

    const query = `
      UPDATE products 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await database.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    res.json({
      success: true,
      message: 'Product updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update product',
      message: error.message
    });
  }
});

// DELETE /api/products/:id - Delete product
router.delete('/:id', [
  param('id').isInt({ min: 1 }).withMessage('Product ID must be a positive integer')
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if product exists and has dependencies
    const checkQuery = `
      SELECT 
        p.*,
        (SELECT COUNT(*) FROM order_items WHERE product_id = p.id) as order_count,
        (SELECT COUNT(*) FROM cart_items WHERE product_id = p.id) as cart_count
      FROM products p
      WHERE p.id = $1
    `;

    const checkResult = await database.query(checkQuery, [id]);

    if (checkResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    const product = checkResult.rows[0];

    // Check for dependencies
    if (product.order_count > 0 || product.cart_count > 0) {
      return res.status(409).json({
        success: false,
        error: 'Cannot delete product with existing orders or cart items',
        dependencies: {
          orders: product.order_count,
          cart_items: product.cart_count
        }
      });
    }

    // Delete product image if exists
    if (product.image_path) {
      try {
        const imagePath = product.image_path.replace('/uploads/', 'uploads/');
        if (fs.existsSync(imagePath)) {
          fs.unlinkSync(imagePath);
        }
      } catch (error) {
        console.warn('Could not delete product image:', error.message);
      }
    }

    // Delete product
    const deleteQuery = 'DELETE FROM products WHERE id = $1 RETURNING *';
    const deleteResult = await database.query(deleteQuery, [id]);

    res.json({
      success: true,
      message: 'Product deleted successfully',
      data: deleteResult.rows[0]
    });

  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete product',
      message: error.message
    });
  }
});

// GET /api/products/featured - Get featured products
router.get('/featured/list', async (req, res) => {
  try {
    const query = `
      SELECT 
        p.*,
        c.name as category_name,
        COALESCE(AVG(pr.rating), 0) as average_rating,
        COUNT(pr.id) as review_count
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
      WHERE p.is_featured = true AND p.is_available = true
      GROUP BY p.id, c.name
      ORDER BY p.created_at DESC
      LIMIT 10
    `;

    const result = await database.query(query);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching featured products:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch featured products',
      message: error.message
    });
  }
});

// GET /api/products/popular - Get popular products
router.get('/popular/list', async (req, res) => {
  try {
    const query = `
      SELECT 
        p.*,
        c.name as category_name,
        COALESCE(AVG(pr.rating), 0) as average_rating,
        COUNT(pr.id) as review_count,
        COUNT(DISTINCT oi.id) as order_count,
        SUM(oi.quantity) as total_sold
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
      LEFT JOIN order_items oi ON p.id = oi.product_id
      LEFT JOIN orders o ON oi.order_id = o.id AND o.status = 'completed'
      WHERE p.is_available = true
      GROUP BY p.id, c.name
      HAVING COUNT(DISTINCT oi.id) > 0
      ORDER BY total_sold DESC, average_rating DESC
      LIMIT 20
    `;

    const result = await database.query(query);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching popular products:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch popular products',
      message: error.message
    });
  }
});

// POST /api/products/:id/reviews - Add product review
router.post('/:id/reviews', [
  param('id').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('review_text').optional().isLength({ max: 1000 }).withMessage('Review text must be less than 1000 characters'),
  body('user_id').optional().isUUID().withMessage('User ID must be a valid UUID')
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, review_text, user_id } = req.body;

    // Check if product exists
    const productCheck = await database.query('SELECT id FROM products WHERE id = $1', [id]);
    if (productCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    const query = `
      INSERT INTO product_reviews (product_id, user_id, rating, review_text)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;

    const result = await database.query(query, [id, user_id, rating, review_text]);

    res.status(201).json({
      success: true,
      message: 'Review added successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error adding review:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add review',
      message: error.message
    });
  }
});

module.exports = router;