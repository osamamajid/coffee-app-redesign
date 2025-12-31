# BrewMaster Coffee Shop - Complete PostgreSQL Integration

A comprehensive coffee shop management system with PostgreSQL database, Flutter frontend, and Node.js backend.

## 🗄️ Database Features

### PostgreSQL Integration
- **Advanced Database Schema**: Complete relational database with normalized tables
- **Connection Pooling**: Efficient PostgreSQL connection management
- **Error Handling**: Robust error handling and recovery mechanisms
- **Data Validation**: Server-side and database-level data validation
- **Performance Optimization**: Indexed queries and optimized database structure

### Database Schema
- **Products**: Coffee items, categories, pricing, inventory
- **Users**: Customer and admin user management
- **Orders**: Complete order processing with order items
- **Categories**: Hierarchical product categorization
- **Cart Management**: Persistent shopping cart functionality
- **Analytics**: Sales tracking and reporting data

### Backup & Recovery
- **Automated Backups**: Complete database backup scripts
- **Point-in-Time Recovery**: Restore to any backup point
- **Data Integrity**: Consistent backup and restore operations
- **Backup Management**: Automatic cleanup of old backups

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- Flutter 3.0+

### Backend Setup

1. **Install Dependencies**
```bash
cd backend
npm install
```

2. **Configure Environment**
```bash
cp .env.example .env
# Edit .env with your PostgreSQL credentials
```

3. **Initialize Database**
```bash
npm run init-db
```

4. **Seed Sample Data**
```bash
npm run seed-db
```

5. **Start Backend Server**
```bash
npm run dev
```

### Frontend Setup

1. **Install Dependencies**
```bash
flutter pub get
```

2. **Run Application**
```bash
flutter run
```

## 📋 Database Scripts

### Initialization
```bash
# Initialize database schema
npm run init-db

# Seed with sample coffee products
npm run seed-db
```

### Backup & Recovery
```bash
# Create database backup
npm run backup-db

# List available backups
npm run list-backups

# Restore from backup
npm run restore-db backup_file_path
# or
npm run restore-db 1  # Restore from first backup in list
```

### Manual Backup
```bash
# Run backup script directly
node backend/scripts/backupDatabase.js
```

### Manual Restore
```bash
# List available backups
node backend/scripts/restoreDatabase.js

# Restore specific backup
node backend/scripts/restoreDatabase.js path/to/backup.sql
```

## 🔧 API Endpoints

### Products
- `GET /api/products` - Get all products with filtering
- `GET /api/products/featured/list` - Get featured products
- `GET /api/products/popular/list` - Get popular products
- `GET /api/products/:id` - Get product by ID
- `POST /api/products` - Create new product (admin)
- `PUT /api/products/:id` - Update product (admin)
- `DELETE /api/products/:id` - Delete product (admin)

### Cart Management
- `GET /api/cart` - Get cart contents
- `POST /api/cart` - Add item to cart
- `PUT /api/cart/:id` - Update cart item
- `DELETE /api/cart/:id` - Remove cart item
- `DELETE /api/cart` - Clear cart

### Orders
- `POST /api/orders` - Create new order
- `GET /api/orders` - Get order history

### Analytics
- `GET /api/analytics/sales` - Sales analytics
- `GET /api/analytics/popular-products` - Popular products
- `GET /api/analytics/daily-sales` - Daily sales data

### Admin
- `GET /api/admin/dashboard` - Dashboard data
- `GET /api/admin/products` - Product management
- `GET /api/admin/orders` - Order management

## 📊 Database Schema

### Products Table
```sql
CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL,
  category_id INTEGER REFERENCES categories(id),
  image_path VARCHAR(255),
  is_available BOOLEAN DEFAULT true,
  stock_quantity INTEGER DEFAULT 0,
  is_featured BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Categories Table
```sql
CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT,
  parent_id INTEGER REFERENCES categories(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Orders Table
```sql
CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  customer_name VARCHAR(255),
  customer_phone VARCHAR(20),
  order_type VARCHAR(50) DEFAULT 'takeaway',
  status VARCHAR(50) DEFAULT 'pending',
  total_amount DECIMAL(10,2) NOT NULL,
  special_instructions TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Order Items Table
```sql
CREATE TABLE order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  quantity INTEGER NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  total_price DECIMAL(10,2) NOT NULL,
  customizations JSONB,
  notes TEXT
);
```

## 🧪 Testing

### Backend Testing
```bash
cd backend
npm test
```

### Frontend Testing
```bash
flutter test
```

### Database Testing
```bash
# Test database connection
node backend/scripts/testConnection.js

# Run database integrity checks
node backend/scripts/checkIntegrity.js
```

## 🔒 Security Features

- **Input Validation**: All inputs validated using Joi
- **SQL Injection Protection**: Parameterized queries
- **CORS Configuration**: Proper cross-origin setup
- **Rate Limiting**: API rate limiting protection
- **Helmet Security**: Security headers protection

## 📈 Performance Features

- **Connection Pooling**: PostgreSQL connection pooling
- **Query Optimization**: Indexed queries for performance
- **Caching**: In-memory caching for frequently accessed data
- **Compression**: Response compression enabled
- **Pagination**: Efficient data pagination

## 🔧 Configuration

### Environment Variables (.env)
```env
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=coffee_shop_db
DB_USER=coffee_user
DB_PASSWORD=your_password

# Server Configuration
PORT=3000
NODE_ENV=development

# JWT Configuration
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=24h

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

## 📁 Project Structure

```
coffee_shop_app/
├── backend/
│   ├── scripts/
│   │   ├── initDatabase.js
│   │   ├── seedDatabase.js
│   │   ├── backupDatabase.js
│   │   └── restoreDatabase.js
│   ├── routes/
│   │   ├── products.js
│   │   ├── orders.js
│   │   ├── cart.js
│   │   └── analytics.js
│   ├── database/
│   │   └── connection.js
│   └── server.js
├── database/
│   └── schema.sql
└── lib/
    ├── model/
    │   ├── coffee_item.dart
    │   ├── product_manager.dart
    │   └── cart_manager.dart
    └── admin/
        └── add_product_view.dart
```

## 🚨 Troubleshooting

### Database Connection Issues
1. Check PostgreSQL is running: `pg_ctl status`
2. Verify credentials in `.env` file
3. Test connection: `npm run test-connection`

### Backup Issues
1. Ensure PostgreSQL service is running
2. Check write permissions for backup directory
3. Verify database credentials

### Performance Issues
1. Check database indexes
2. Monitor connection pool usage
3. Review slow query logs

## 📞 Support

For issues or questions:
1. Check the troubleshooting section
2. Review API documentation
3. Check database logs
4. Verify environment configuration

## 🔄 Backup Strategy

### Automated Backups
- **Frequency**: Daily automated backups
- **Retention**: Keep 10 most recent backups
- **Storage**: Local backup directory with automatic cleanup
- **Testing**: Regular backup verification

### Recovery Procedures
1. **Identify Issue**: Determine data loss or corruption
2. **Stop Services**: Stop application services
3. **Restore Backup**: Use restore script
4. **Verify Data**: Check data integrity
5. **Restart Services**: Resume normal operations

## 📊 Monitoring

### Database Monitoring
- Connection pool utilization
- Query performance metrics
- Database size and growth
- Error rates and types

### Application Monitoring
- API response times
- Error rates
- User activity patterns
- System resource usage

---

**BrewMaster Coffee Shop** - Complete PostgreSQL integration with professional-grade database management, backup, and recovery systems.
#   c o f f e e - a p p - r e d e s i g n  
 