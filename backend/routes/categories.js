// Categories API Routes
// Advanced category management with PostgreSQL integration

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

// GET /api/categories - Get all categories
router.get('/', [
  query('include_products').optional().isBoolean().toBoolean(),
  query('active_only').optional().isBoolean().toBoolean()
], handleValidationErrors, async (req, res) => {
  try {
    const { include_products = false, active_only = true } = req.query;

    let query = `
      SELECT 
        c.*,
        COUNT(DISTINCT p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id AND p.is_available = true
    `;

    const params = [];
    if (active_only) {
      query += ' WHERE c.is_active = true';
    }

    query += `
      GROUP BY c.id
      ORDER BY c.display_order, c.name
    `;

    const result = await database.query(query, params);

    let categories = result.rows;

    // Optionally include products for each category
    if (include_products) {
      for (let category of categories) {
        const productsQuery = `
          SELECT 
            p.*,
            COALESCE(AVG(pr.rating), 0) as average_rating,
            COUNT(pr.id) as review_count
          FROM products p
          LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
          WHERE p.category_id = $1 AND p.is_available = true
          GROUP BY p.id
          ORDER BY p.is_featured DESC, p.name
        `;
        
        const productsResult = await database.query(productsQuery, [category.id]);
        category.products = productsResult.rows;
      }
    }

    res.json({
      success: true,
      data: categories
    });

  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch categories',
      message: error.message
    });
  }
});

// GET /api/categories/:id - Get single category by ID
router.get('/:id', [
  param('id').isInt({ min: 1 }).withMessage('Category ID must be a positive integer'),
  query('include_products').optional().isBoolean().toBoolean()
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { include_products = false } = req.query;

    const query = `
      SELECT 
        c.*,
        COUNT(DISTINCT p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id AND p.is_available = true
      WHERE c.id = $1
      GROUP BY c.id
    `;

    const result = await database.query(query, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Category not found'
      });
    }

    let category = result.rows[0];

    // Include products if requested
    if (include_products) {
      const productsQuery = `
        SELECT 
          p.*,
          COALESCE(AVG(pr.rating), 0) as average_rating,
          COUNT(pr.id) as review_count
        FROM products p
        LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
        WHERE p.category_id = $1 AND p.is_available = true
        GROUP BY p.id
        ORDER BY p.is_featured DESC, p.name
      `;
      
      const productsResult = await database.query(productsQuery, [id]);
      category.products = productsResult.rows;
    }

    res.json({
      success: true,
      data: category
    });

  } catch (error) {
    console.error('Error fetching category:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch category',
      message: error.message
    });
  }
});

// POST /api/categories - Create new category
router.post('/', [
  body('name').isLength({ min: 1, max: 100 }).withMessage('Category name is required and must be less than 100 characters'),
  body('description').optional().isLength({ max: 500 }).withMessage('Description must be less than 500 characters'),
  body('display_order').optional().isInt({ min: 0 }).withMessage('Display order must be a positive integer'),
  body('is_active').optional().isBoolean().toBoolean()
], handleValidationErrors, async (req, res) => {
  try {
    const { name, description, display_order = 0, is_active = true } = req.body;

    // Check if category name already exists
    const existingCheck = await database.query(
      'SELECT id FROM categories WHERE name ILIKE $1',
      [name]
    );

    if (existingCheck.rows.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'Category with this name already exists'
      });
    }

    const query = `
      INSERT INTO categories (name, description, display_order, is_active)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;

    const result = await database.query(query, [name, description, display_order, is_active]);

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error creating category:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create category',
      message: error.message
    });
  }
});

// PUT /api/categories/:id - Update category
router.put('/:id', [
  param('id').isInt({ min: 1 }).withMessage('Category ID must be a positive integer'),
  body('name').optional().isLength({ min: 1, max: 100 }).withMessage('Category name must be less than 100 characters'),
  body('description').optional().isLength({ max: 500 }).withMessage('Description must be less than 500 characters'),
  body('display_order').optional().isInt({ min: 0 }).withMessage('Display order must be a positive integer'),
  body('is_active').optional().isBoolean().toBoolean()
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, display_order, is_active } = req.body;

    // Check if category exists
    const existsCheck = await database.query('SELECT id FROM categories WHERE id = $1', [id]);
    if (existsCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Category not found'
      });
    }

    // Check if name already exists (if name is being updated)
    if (name) {
      const nameCheck = await database.query(
        'SELECT id FROM categories WHERE name ILIKE $1 AND id != $2',
        [name, id]
      );
      
      if (nameCheck.rows.length > 0) {
        return res.status(409).json({
          success: false,
          error: 'Category with this name already exists'
        });
      }
    }

    // Build dynamic update query
    const fields = [];
    const values = [];
    let paramCount = 0;

    if (name !== undefined) {
      paramCount++;
      fields.push(`name = $${paramCount}`);
      values.push(name);
    }

    if (description !== undefined) {
      paramCount++;
      fields.push(`description = $${paramCount}`);
      values.push(description);
    }

    if (display_order !== undefined) {
      paramCount++;
      fields.push(`display_order = $${paramCount}`);
      values.push(display_order);
    }

    if (is_active !== undefined) {
      paramCount++;
      fields.push(`is_active = $${paramCount}`);
      values.push(is_active);
    }

    if (fields.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No fields to update'
      });
    }

    paramCount++;
    values.push(id);

    const query = `
      UPDATE categories 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await database.query(query, values);

    res.json({
      success: true,
      message: 'Category updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating category:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update category',
      message: error.message
    });
  }
});

// DELETE /api/categories/:id - Delete category
router.delete('/:id', [
  param('id').isInt({ min: 1 }).withMessage('Category ID must be a positive integer')
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if category exists
    const existsCheck = await database.query('SELECT id FROM categories WHERE id = $1', [id]);
    if (existsCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Category not found'
      });
    }

    // Check if category has products
    const productsCheck = await database.query(
      'SELECT COUNT(*) as count FROM products WHERE category_id = $1',
      [id]
    );

    if (parseInt(productsCheck.rows[0].count) > 0) {
      return res.status(409).json({
        success: false,
        error: 'Cannot delete category with existing products',
        product_count: parseInt(productsCheck.rows[0].count)
      });
    }

    // Delete category
    const deleteQuery = 'DELETE FROM categories WHERE id = $1 RETURNING *';
    const result = await database.query(deleteQuery, [id]);

    res.json({
      success: true,
      message: 'Category deleted successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete category',
      message: error.message
    });
  }
});

// GET /api/categories/:id/products - Get products in category
router.get('/:id/products', [
  param('id').isInt({ min: 1 }).withMessage('Category ID must be a positive integer'),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
  query('sortBy').optional().isIn(['name', 'price', 'created_at', 'popularity']),
  query('sortOrder').optional().isIn(['asc', 'desc'])
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      page = 1, 
      limit = 20, 
      sortBy = 'name', 
      sortOrder = 'asc' 
    } = req.query;

    const offset = (page - 1) * limit;

    // Check if category exists
    const categoryCheck = await database.query('SELECT id, name FROM categories WHERE id = $1', [id]);
    if (categoryCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Category not found'
      });
    }

    const query = `
      SELECT 
        p.*,
        COALESCE(AVG(pr.rating), 0) as average_rating,
        COUNT(pr.id) as review_count
      FROM products p
      LEFT JOIN product_reviews pr ON p.id = pr.product_id AND pr.is_approved = true
      WHERE p.category_id = $1 AND p.is_available = true
      GROUP BY p.id
      ORDER BY p.${sortBy} ${sortOrder.toUpperCase()}
      LIMIT $2 OFFSET $3
    `;

    const result = await database.query(query, [id, limit, offset]);

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total
      FROM products p
      WHERE p.category_id = $1 AND p.is_available = true
    `;

    const countResult = await database.query(countQuery, [id]);
    const totalProducts = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(totalProducts / limit);

    res.json({
      success: true,
      data: {
        products: result.rows,
        category: categoryCheck.rows[0],
        pagination: {
          current_page: page,
          total_pages: totalPages,
          total_products: totalProducts,
          products_per_page: limit
        }
      }
    });

  } catch (error) {
    console.error('Error fetching category products:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch category products',
      message: error.message
    });
  }
});

module.exports = router;