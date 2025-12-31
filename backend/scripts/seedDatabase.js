// Database Seeding Script
// Populates BrewMaster Coffee Shop database with sample data

const { v4: uuidv4 } = require('uuid');
require('dotenv').config();
const database = require('../database/connection');

async function seedDatabase() {
  try {
    console.log('🌱 Starting database seeding...\n');

    // Check if database is initialized
    const tablesCheck = await database.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'categories'
      ) as tables_exist;
    `);

    if (!tablesCheck.rows[0].tables_exist) {
      throw new Error('Database not initialized. Please run: npm run init-db');
    }

    // Check if data already exists
    const existingData = await database.query('SELECT COUNT(*) as count FROM categories');
    if (parseInt(existingData.rows[0].count) > 0) {
      console.log('⚠️  Database already contains data. Do you want to continue? (y/N)');
      // For automated seeding, we'll continue
      console.log('Continuing with seeding...');
    }

    await database.transaction(async (client) => {
      // 1. Seed Categories
      console.log('📂 Seeding categories...');
      const categories = [
        {
          name: 'Coffee',
          description: 'Premium coffee beverages made from the finest beans',
          display_order: 1
        },
        {
          name: 'Tea',
          description: 'Traditional and herbal tea selections',
          display_order: 2
        },
        {
          name: 'Cake',
          description: 'Freshly baked cakes and pastries',
          display_order: 3
        },
        {
          name: 'Snacks',
          description: 'Light bites and healthy snacks',
          display_order: 4
        },
        {
          name: 'Cold Drinks',
          description: 'Refreshing cold beverages and smoothies',
          display_order: 5
        }
      ];

      const categoryIds = {};
      for (const category of categories) {
        const result = await client.query(
          'INSERT INTO categories (name, description, display_order) VALUES ($1, $2, $3) RETURNING id',
          [category.name, category.description, category.display_order]
        );
        categoryIds[category.name] = result.rows[0].id;
        console.log(`  ✅ Created category: ${category.name}`);
      }

      // 2. Seed Products
      console.log('\n☕ Seeding products...');
      const products = [
        // Coffee Products
        {
          name: 'Espresso',
          description: 'Rich and bold espresso shot made from premium Arabica beans. Perfect for coffee enthusiasts who appreciate authentic Italian coffee.',
          price: 3.50,
          category_id: categoryIds['Coffee'],
          image_path: 'assets/espresso.png',
          is_featured: true,
          preparation_time: 5,
          calories: 5,
          allergens: ['milk'],
          ingredients: ['Espresso beans', 'Water'],
          tags: ['coffee', 'espresso', 'bold', 'italian'],
          stock_quantity: 100,
          min_stock_level: 20,
          cost_price: 1.50
        },
        {
          name: 'Cappuccino',
          description: 'Classic cappuccino with equal parts espresso, steamed milk, and velvety foam. Topped with a dusting of cocoa powder.',
          price: 4.50,
          category_id: categoryIds['Coffee'],
          image_path: 'assets/cappuccino.png',
          is_featured: true,
          preparation_time: 8,
          calories: 120,
          allergens: ['milk'],
          ingredients: ['Espresso', 'Steamed milk', 'Milk foam'],
          tags: ['coffee', 'cappuccino', 'classic', 'milky'],
          stock_quantity: 80,
          min_stock_level: 15,
          cost_price: 2.00
        },
        {
          name: 'Latte',
          description: 'Smooth and creamy latte with a perfect balance of espresso and steamed milk. Ideal for those who prefer a milder coffee experience.',
          price: 4.75,
          category_id: categoryIds['Coffee'],
          image_path: 'assets/latte.png',
          is_featured: false,
          preparation_time: 10,
          calories: 190,
          allergens: ['milk'],
          ingredients: ['Espresso', 'Steamed milk', 'Milk foam'],
          tags: ['coffee', 'latte', 'creamy', 'smooth'],
          stock_quantity: 75,
          min_stock_level: 15,
          cost_price: 2.25
        },
        {
          name: 'Americano',
          description: 'Bold American-style coffee made with espresso and hot water. Perfect for those who enjoy a stronger, less milky coffee.',
          price: 3.75,
          category_id: categoryIds['Coffee'],
          image_path: 'assets/americano.png',
          is_featured: false,
          preparation_time: 6,
          calories: 10,
          allergens: [],
          ingredients: ['Espresso', 'Hot water'],
          tags: ['coffee', 'americano', 'bold', 'strong'],
          stock_quantity: 90,
          min_stock_level: 18,
          cost_price: 1.75
        },
        {
          name: 'Mocha',
          description: 'Decadent chocolate and coffee combination with steamed milk, topped with whipped cream and chocolate shavings.',
          price: 5.25,
          category_id: categoryIds['Coffee'],
          image_path: 'assets/mocha.png',
          is_featured: true,
          preparation_time: 12,
          calories: 350,
          allergens: ['milk'],
          ingredients: ['Espresso', 'Chocolate syrup', 'Steamed milk', 'Whipped cream'],
          tags: ['coffee', 'mocha', 'chocolate', 'sweet', 'decadent'],
          stock_quantity: 60,
          min_stock_level: 12,
          cost_price: 2.75
        },

        // Tea Products
        {
          name: 'Green Tea',
          description: 'Refreshing and antioxidant-rich green tea with a delicate, grassy flavor. Sourced from premium tea gardens.',
          price: 3.00,
          category_id: categoryIds['Tea'],
          image_path: 'assets/green_tea.png',
          is_featured: false,
          preparation_time: 5,
          calories: 2,
          allergens: [],
          ingredients: ['Green tea leaves', 'Hot water'],
          tags: ['tea', 'green', 'healthy', 'antioxidants'],
          stock_quantity: 120,
          min_stock_level: 25,
          cost_price: 1.20
        },
        {
          name: 'Earl Grey',
          description: 'Classic British tea infused with bergamot oil for a distinctive citrusy aroma and sophisticated flavor profile.',
          price: 3.25,
          category_id: categoryIds['Tea'],
          image_path: 'assets/earl_grey.png',
          is_featured: false,
          preparation_time: 5,
          calories: 2,
          allergens: [],
          ingredients: ['Black tea', 'Bergamot oil'],
          tags: ['tea', 'earl grey', 'bergamot', 'classic'],
          stock_quantity: 100,
          min_stock_level: 20,
          cost_price: 1.35
        },
        {
          name: 'Chai Latte',
          description: 'Spiced Indian tea with cinnamon, cardamom, and ginger, blended with steamed milk for a warming, aromatic experience.',
          price: 4.25,
          category_id: categoryIds['Tea'],
          image_path: 'assets/chai_latte.png',
          is_featured: true,
          preparation_time: 8,
          calories: 180,
          allergens: ['milk'],
          ingredients: ['Black tea', 'Spices', 'Steamed milk'],
          tags: ['tea', 'chai', 'spiced', 'warming'],
          stock_quantity: 70,
          min_stock_level: 15,
          cost_price: 2.10
        },

        // Cake Products
        {
          name: 'Chocolate Cake',
          description: 'Rich and moist chocolate cake layered with velvety chocolate ganache. A chocolate lover\'s dream come true.',
          price: 5.50,
          category_id: categoryIds['Cake'],
          image_path: 'assets/chocolate_cake.png',
          is_featured: true,
          preparation_time: 3,
          calories: 420,
          allergens: ['gluten', 'eggs', 'milk'],
          ingredients: ['Chocolate', 'Flour', 'Eggs', 'Butter', 'Cream'],
          tags: ['cake', 'chocolate', 'rich', 'dessert'],
          stock_quantity: 25,
          min_stock_level: 5,
          cost_price: 2.75
        },
        {
          name: 'Cheesecake',
          description: 'Creamy New York-style cheesecake with a graham cracker crust. Silky smooth and utterly delicious.',
          price: 6.00,
          category_id: categoryIds['Cake'],
          image_path: 'assets/cheesecake.png',
          is_featured: false,
          preparation_time: 3,
          calories: 380,
          allergens: ['gluten', 'eggs', 'milk'],
          ingredients: ['Cream cheese', 'Graham crackers', 'Eggs', 'Vanilla'],
          tags: ['cake', 'cheesecake', 'creamy', 'classic'],
          stock_quantity: 20,
          min_stock_level: 4,
          cost_price: 3.20
        },
        {
          name: 'Red Velvet Cake',
          description: 'Elegant red velvet cake with smooth cream cheese frosting. A beautiful and delicious treat for special occasions.',
          price: 5.75,
          category_id: categoryIds['Cake'],
          image_path: 'assets/red_velvet.png',
          is_featured: false,
          preparation_time: 3,
          calories: 400,
          allergens: ['gluten', 'eggs', 'milk'],
          ingredients: ['Red velvet batter', 'Cream cheese frosting', 'Food coloring'],
          tags: ['cake', 'red velvet', 'elegant', 'special'],
          stock_quantity: 15,
          min_stock_level: 3,
          cost_price: 2.95
        },

        // Snacks
        {
          name: 'Blueberry Muffin',
          description: 'Freshly baked blueberry muffin with plump, juicy blueberries and a golden crumbly top.',
          price: 3.25,
          category_id: categoryIds['Snacks'],
          image_path: 'assets/blueberry_muffin.png',
          is_featured: false,
          preparation_time: 2,
          calories: 280,
          allergens: ['gluten', 'eggs', 'milk'],
          ingredients: ['Flour', 'Blueberries', 'Eggs', 'Butter', 'Sugar'],
          tags: ['muffin', 'blueberry', 'fresh', 'baked'],
          stock_quantity: 40,
          min_stock_level: 8,
          cost_price: 1.65
        },
        {
          name: 'Croissant',
          description: 'Buttery, flaky croissant with layers that peel apart beautifully. Perfect for a light breakfast or snack.',
          price: 3.75,
          category_id: categoryIds['Snacks'],
          image_path: 'assets/croissant.png',
          is_featured: false,
          preparation_time: 2,
          calories: 230,
          allergens: ['gluten', 'milk'],
          ingredients: ['Flour', 'Butter', 'Yeast', 'Salt'],
          tags: ['croissant', 'buttery', 'flaky', 'french'],
          stock_quantity: 35,
          min_stock_level: 7,
          cost_price: 1.85
        },
        {
          name: 'Avocado Toast',
          description: 'Healthy avocado toast on artisan sourdough bread, topped with cherry tomatoes, microgreens, and a drizzle of olive oil.',
          price: 7.50,
          category_id: categoryIds['Snacks'],
          image_path: 'assets/avocado_toast.png',
          is_featured: true,
          preparation_time: 8,
          calories: 320,
          allergens: ['gluten'],
          ingredients: ['Sourdough bread', 'Avocado', 'Cherry tomatoes', 'Microgreens', 'Olive oil'],
          tags: ['avocado', 'toast', 'healthy', 'fresh'],
          stock_quantity: 30,
          min_stock_level: 6,
          cost_price: 4.25
        },

        // Cold Drinks
        {
          name: 'Iced Coffee',
          description: 'Refreshing iced coffee brewed fresh and served over ice. Perfect for hot days when you need your caffeine fix.',
          price: 3.75,
          category_id: categoryIds['Cold Drinks'],
          image_path: 'assets/iced_coffee.png',
          is_featured: true,
          preparation_time: 5,
          calories: 15,
          allergens: [],
          ingredients: ['Brewed coffee', 'Ice', 'Simple syrup'],
          tags: ['iced', 'coffee', 'cold', 'refreshing'],
          stock_quantity: 100,
          min_stock_level: 20,
          cost_price: 1.75
        },
        {
          name: 'Fruit Smoothie',
          description: 'Vitamin-packed smoothie blend with fresh bananas, strawberries, and mango. A healthy and delicious treat.',
          price: 5.25,
          category_id: categoryIds['Cold Drinks'],
          image_path: 'assets/fruit_smoothie.png',
          is_featured: false,
          preparation_time: 6,
          calories: 180,
          allergens: [],
          ingredients: ['Banana', 'Strawberry', 'Mango', 'Yogurt', 'Honey'],
          tags: ['smoothie', 'fruit', 'healthy', 'vitamins'],
          stock_quantity: 50,
          min_stock_level: 10,
          cost_price: 2.85
        },
        {
          name: 'Iced Green Tea',
          description: 'Cool and refreshing iced green tea with a hint of honey and mint. The perfect healthy beverage choice.',
          price: 3.50,
          category_id: categoryIds['Cold Drinks'],
          image_path: 'assets/iced_green_tea.png',
          is_featured: false,
          preparation_time: 5,
          calories: 25,
          allergens: [],
          ingredients: ['Green tea', 'Ice', 'Honey', 'Mint'],
          tags: ['iced', 'tea', 'green', 'healthy'],
          stock_quantity: 80,
          min_stock_level: 16,
          cost_price: 1.60
        }
      ];

      const productIds = {};
      for (const product of products) {
        const result = await client.query(
          `INSERT INTO products (
            name, description, price, category_id, image_path, is_featured,
            preparation_time, calories, allergens, ingredients, tags,
            stock_quantity, min_stock_level, cost_price
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
          [
            product.name, product.description, product.price, product.category_id,
            product.image_path, product.is_featured, product.preparation_time,
            product.calories, product.allergens, product.ingredients, product.tags,
            product.stock_quantity, product.min_stock_level, product.cost_price
          ]
        );
        productIds[product.name] = result.rows[0].id;
        console.log(`  ✅ Created product: ${product.name}`);
      }

      // 3. Seed Product Variants
      console.log('\n🎯 Seeding product variants...');
      const variants = [
        // Size variants
        { product_id: productIds['Espresso'], name: 'Single Shot', price_modifier: 0, is_default: true, display_order: 1 },
        { product_id: productIds['Espresso'], name: 'Double Shot', price_modifier: 1.50, is_default: false, display_order: 2 },
        
        { product_id: productIds['Cappuccino'], name: 'Small (8oz)', price_modifier: 0, is_default: true, display_order: 1 },
        { product_id: productIds['Cappuccino'], name: 'Large (12oz)', price_modifier: 1.00, is_default: false, display_order: 2 },
        
        { product_id: productIds['Latte'], name: 'Small (8oz)', price_modifier: 0, is_default: true, display_order: 1 },
        { product_id: productIds['Latte'], name: 'Large (12oz)', price_modifier: 1.25, is_default: false, display_order: 2 },
        
        // Milk alternatives
        { product_id: productIds['Cappuccino'], name: 'Oat Milk', price_modifier: 0.50, is_default: false, display_order: 3 },
        { product_id: productIds['Latte'], name: 'Almond Milk', price_modifier: 0.75, is_default: false, display_order: 4 },
        { product_id: productIds['Latte'], name: 'Soy Milk', price_modifier: 0.50, is_default: false, display_order: 5 },
        
        // Flavor variants
        { product_id: productIds['Iced Coffee'], name: 'Vanilla', price_modifier: 0.50, is_default: false, display_order: 1 },
        { product_id: productIds['Iced Coffee'], name: 'Caramel', price_modifier: 0.75, is_default: false, display_order: 2 },
        
        // Cake slices
        { product_id: productIds['Chocolate Cake'], name: 'Whole Cake', price_modifier: 0, is_default: true, display_order: 1 },
        { product_id: productIds['Chocolate Cake'], name: 'Slice', price_modifier: -3.50, is_default: false, display_order: 2 },
        
        { product_id: productIds['Cheesecake'], name: 'Whole Cheesecake', price_modifier: 0, is_default: true, display_order: 1 },
        { product_id: productIds['Cheesecake'], name: 'Slice', price_modifier: -4.00, is_default: false, display_order: 2 }
      ];

      for (const variant of variants) {
        await client.query(
          'INSERT INTO product_variants (product_id, name, price_modifier, is_default, display_order) VALUES ($1, $2, $3, $4, $5)',
          [variant.product_id, variant.name, variant.price_modifier, variant.is_default, variant.display_order]
        );
        console.log(`  ✅ Created variant: ${variant.name}`);
      }

      // 4. Seed Sample Users
      console.log('\n👥 Seeding sample users...');
      const users = [
        {
          email: 'admin@brewmaster.com',
          first_name: 'Admin',
          last_name: 'User',
          phone: '+1-555-0101',
          loyalty_points: 1000,
          is_admin: true,
          is_active: true
        },
        {
          email: 'john.doe@email.com',
          first_name: 'John',
          last_name: 'Doe',
          phone: '+1-555-0102',
          loyalty_points: 250,
          is_admin: false,
          is_active: true
        },
        {
          email: 'jane.smith@email.com',
          first_name: 'Jane',
          last_name: 'Smith',
          phone: '+1-555-0103',
          loyalty_points: 180,
          is_admin: false,
          is_active: true
        }
      ];

      const userIds = {};
      for (const user of users) {
        const result = await client.query(
          `INSERT INTO users (email, first_name, last_name, phone, loyalty_points, is_admin, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [user.email, user.first_name, user.last_name, user.phone, user.loyalty_points, user.is_admin, user.is_active]
        );
        userIds[user.email] = result.rows[0].id;
        console.log(`  ✅ Created user: ${user.first_name} ${user.last_name}`);
      }

      // 5. Seed System Settings
      console.log('\n⚙️  Seeding system settings...');
      const settings = [
        { key: 'app.name', value: 'BrewMaster Coffee Shop', type: 'string', description: 'Application name', is_public: true },
        { key: 'app.version', value: '1.0.0', type: 'string', description: 'Application version', is_public: false },
        { key: 'shop.tax_rate', value: '0.08', type: 'number', description: 'Sales tax rate', is_public: false },
        { key: 'shop.currency', value: 'USD', type: 'string', description: 'Default currency', is_public: true },
        { key: 'shop.loyalty_points_per_dollar', value: '1', type: 'number', description: 'Loyalty points earned per dollar spent', is_public: false },
        { key: 'orders.default_preparation_time', value: '15', type: 'number', description: 'Default order preparation time in minutes', is_public: false },
        { key: 'inventory.low_stock_threshold', value: '10', type: 'number', description: 'Low stock alert threshold', is_public: false },
        { key: 'features.enable_reviews', value: 'true', type: 'boolean', description: 'Enable product reviews', is_public: true },
        { key: 'features.enable_loyalty_program', value: 'true', type: 'boolean', description: 'Enable loyalty program', is_public: false },
        { key: 'features.enable_delivery', value: 'false', type: 'boolean', description: 'Enable delivery orders', is_public: true }
      ];

      for (const setting of settings) {
        await client.query(
          'INSERT INTO system_settings (setting_key, setting_value, setting_type, description, is_public) VALUES ($1, $2, $3, $4, $5)',
          [setting.key, setting.value, setting.type, setting.description, setting.is_public]
        );
        console.log(`  ✅ Created setting: ${setting.key}`);
      }

      // 6. Seed Sample Orders (optional, for demo)
      console.log('\n📦 Seeding sample orders...');
      const sampleOrders = [
        {
          user_id: userIds['john.doe@email.com'],
          order_type: 'takeaway',
          customer_name: 'John Doe',
          customer_phone: '+1-555-0102',
          subtotal: 8.75,
          tax_amount: 0.70,
          total_amount: 9.45,
          payment_method: 'cash',
          payment_status: 'paid',
          status: 'completed',
          special_instructions: 'Extra hot please'
        },
        {
          user_id: userIds['jane.smith@email.com'],
          order_type: 'dine-in',
          customer_name: 'Jane Smith',
          customer_phone: '+1-555-0103',
          subtotal: 15.25,
          tax_amount: 1.22,
          total_amount: 16.47,
          payment_method: 'card',
          payment_status: 'paid',
          status: 'ready',
          special_instructions: 'No foam on cappuccino'
        }
      ];

      for (const order of sampleOrders) {
        const orderResult = await client.query(
          `INSERT INTO orders (
            user_id, order_type, customer_name, customer_phone, subtotal, 
            tax_amount, total_amount, payment_method, payment_status, status, special_instructions
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
          [
            order.user_id, order.order_type, order.customer_name, order.customer_phone,
            order.subtotal, order.tax_amount, order.total_amount, order.payment_method,
            order.payment_status, order.status, order.special_instructions
          ]
        );
        
        const orderId = orderResult.rows[0].id;
        console.log(`  ✅ Created order: ${orderId}`);
      }

    });

    console.log('\n🎉 Database seeding completed successfully!');
    console.log('✨ Your BrewMaster Coffee Shop is ready to serve!\n');

    return true;

  } catch (error) {
    console.error('💥 Database seeding failed:', error.message);
    console.error('\n🔧 Troubleshooting tips:');
    console.error('1. Make sure database is initialized: npm run init-db');
    console.error('2. Check your database connection');
    console.error('3. Verify user permissions');
    throw error;
  }
}

// Main execution
async function main() {
  try {
    console.log('='.repeat(60));
    console.log('    BrewMaster Coffee Shop - Database Seeding');
    console.log('='.repeat(60));
    console.log();

    await seedDatabase();
    
    console.log('='.repeat(60));
    console.log('    Seeding Complete! Next Steps:');
    console.log('='.repeat(60));
    console.log('1. Run: npm start (to start the server)');
    console.log('2. Visit: http://localhost:3000/api (for API documentation)');
    console.log('3. Test the API endpoints with your Flutter app');
    console.log();

    process.exit(0);

  } catch (error) {
    console.error('\n💥 Seeding failed:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { seedDatabase };