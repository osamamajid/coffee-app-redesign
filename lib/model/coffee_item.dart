class CoffeeItem {
  final int id;
  final String name;
  final String imagePath;
  final double price;
  final String description;
  final String category;
  final bool isAvailable;
  final bool isFeatured;
  final int preparationTime;
  final int? calories;
  final List<String>? allergens;
  final List<String>? ingredients;
  final List<String>? tags;
  final int stockQuantity;
  final int minStockLevel;
  final double? costPrice;
  final double averageRating;
  final int reviewCount;
  final int orderCount;
  final DateTime createdAt;
  final DateTime updatedAt;

  const CoffeeItem({
    required this.id,
    required this.name,
    required this.imagePath,
    required this.price,
    required this.description,
    required this.category,
    this.isAvailable = true,
    this.isFeatured = false,
    this.preparationTime = 15,
    this.calories,
    this.allergens,
    this.ingredients,
    this.tags,
    this.stockQuantity = 0,
    this.minStockLevel = 5,
    this.costPrice,
    this.averageRating = 0.0,
    this.reviewCount = 0,
    this.orderCount = 0,
    required this.createdAt,
    required this.updatedAt,
  });

  // JSON serialization methods
  factory CoffeeItem.fromJson(Map<String, dynamic> json) {
    return CoffeeItem(
      id: json['id'] ?? 0,
      name: json['name'] ?? '',
      imagePath: json['image_path'] ?? json['imagePath'] ?? '',
      price: (json['price'] ?? 0).toDouble(),
      description: json['description'] ?? '',
      category: json['category_name'] ?? json['category'] ?? '',
      isAvailable: json['is_available'] ?? true,
      isFeatured: json['is_featured'] ?? false,
      preparationTime: json['preparation_time'] ?? 15,
      calories: json['calories'],
      allergens: json['allergens'] is List 
        ? List<String>.from(json['allergens']) 
        : json['allergens'] != null 
          ? [json['allergens'].toString()] 
          : null,
      ingredients: json['ingredients'] is List 
        ? List<String>.from(json['ingredients']) 
        : json['ingredients'] != null 
          ? [json['ingredients'].toString()] 
          : null,
      tags: json['tags'] is List 
        ? List<String>.from(json['tags']) 
        : json['tags'] != null 
          ? [json['tags'].toString()] 
          : null,
      stockQuantity: json['stock_quantity'] ?? 0,
      minStockLevel: json['min_stock_level'] ?? 5,
      costPrice: json['cost_price']?.toDouble(),
      averageRating: (json['average_rating'] ?? 0).toDouble(),
      reviewCount: json['review_count'] ?? 0,
      orderCount: json['order_count'] ?? 0,
      createdAt: json['created_at'] != null 
        ? DateTime.parse(json['created_at']) 
        : DateTime.now(),
      updatedAt: json['updated_at'] != null 
        ? DateTime.parse(json['updated_at']) 
        : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'image_path': imagePath,
      'price': price,
      'description': description,
      'category_name': category,
      'is_available': isAvailable,
      'is_featured': isFeatured,
      'preparation_time': preparationTime,
      'calories': calories,
      'allergens': allergens,
      'ingredients': ingredients,
      'tags': tags,
      'stock_quantity': stockQuantity,
      'min_stock_level': minStockLevel,
      'cost_price': costPrice,
      'average_rating': averageRating,
      'review_count': reviewCount,
      'order_count': orderCount,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  // Helper methods
  bool get isLowStock => stockQuantity <= minStockLevel;
  bool get isOutOfStock => stockQuantity == 0;
  String get stockStatus {
    if (isOutOfStock) return 'Out of Stock';
    if (isLowStock) return 'Low Stock';
    return 'In Stock';
  }

  CoffeeItem copyWith({
    int? id,
    String? name,
    String? imagePath,
    double? price,
    String? description,
    String? category,
    bool? isAvailable,
    bool? isFeatured,
    int? preparationTime,
    int? calories,
    List<String>? allergens,
    List<String>? ingredients,
    List<String>? tags,
    int? stockQuantity,
    int? minStockLevel,
    double? costPrice,
    double? averageRating,
    int? reviewCount,
    int? orderCount,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return CoffeeItem(
      id: id ?? this.id,
      name: name ?? this.name,
      imagePath: imagePath ?? this.imagePath,
      price: price ?? this.price,
      description: description ?? this.description,
      category: category ?? this.category,
      isAvailable: isAvailable ?? this.isAvailable,
      isFeatured: isFeatured ?? this.isFeatured,
      preparationTime: preparationTime ?? this.preparationTime,
      calories: calories ?? this.calories,
      allergens: allergens ?? this.allergens,
      ingredients: ingredients ?? this.ingredients,
      tags: tags ?? this.tags,
      stockQuantity: stockQuantity ?? this.stockQuantity,
      minStockLevel: minStockLevel ?? this.minStockLevel,
      costPrice: costPrice ?? this.costPrice,
      averageRating: averageRating ?? this.averageRating,
      reviewCount: reviewCount ?? this.reviewCount,
      orderCount: orderCount ?? this.orderCount,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  @override
  String toString() {
    return 'CoffeeItem(id: $id, name: $name, price: \$${price.toStringAsFixed(2)}, category: $category)';
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is CoffeeItem && other.id == id;
  }

  @override
  int get hashCode => id.hashCode;
}

// Product category model
class ProductCategory {
  final int id;
  final String name;
  final String description;
  final int displayOrder;
  final bool isActive;
  final int productCount;
  final DateTime createdAt;
  final DateTime updatedAt;

  const ProductCategory({
    required this.id,
    required this.name,
    required this.description,
    required this.displayOrder,
    this.isActive = true,
    this.productCount = 0,
    required this.createdAt,
    required this.updatedAt,
  });

  factory ProductCategory.fromJson(Map<String, dynamic> json) {
    return ProductCategory(
      id: json['id'] ?? 0,
      name: json['name'] ?? '',
      description: json['description'] ?? '',
      displayOrder: json['display_order'] ?? 0,
      isActive: json['is_active'] ?? true,
      productCount: json['product_count'] ?? 0,
      createdAt: json['created_at'] != null 
        ? DateTime.parse(json['created_at']) 
        : DateTime.now(),
      updatedAt: json['updated_at'] != null 
        ? DateTime.parse(json['updated_at']) 
        : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'description': description,
      'display_order': displayOrder,
      'is_active': isActive,
      'product_count': productCount,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }
}

// Cart item model
class CartItem {
  final int id;
  final CoffeeItem product;
  final int quantity;
  final DateTime createdAt;
  final DateTime updatedAt;
  final double totalPrice;

  const CartItem({
    required this.id,
    required this.product,
    required this.quantity,
    required this.createdAt,
    required this.updatedAt,
    required this.totalPrice,
  });

  factory CartItem.fromJson(Map<String, dynamic> json) {
    return CartItem(
      id: json['id'] ?? 0,
      product: CoffeeItem.fromJson(json),
      quantity: json['quantity'] ?? 1,
      createdAt: json['created_at'] != null 
        ? DateTime.parse(json['created_at']) 
        : DateTime.now(),
      updatedAt: json['updated_at'] != null 
        ? DateTime.parse(json['updated_at']) 
        : DateTime.now(),
      totalPrice: (json['total_price'] ?? 0).toDouble(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'product_id': product.id,
      'quantity': quantity,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
      'total_price': totalPrice,
    };
  }

  CartItem copyWith({
    int? id,
    CoffeeItem? product,
    int? quantity,
    DateTime? createdAt,
    DateTime? updatedAt,
    double? totalPrice,
  }) {
    return CartItem(
      id: id ?? this.id,
      product: product ?? this.product,
      quantity: quantity ?? this.quantity,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      totalPrice: totalPrice ?? this.totalPrice,
    );
  }
}

// Order model
class Order {
  final String id;
  final String orderNumber;
  final String orderType;
  final String status;
  final String paymentStatus;
  final String paymentMethod;
  final String customerName;
  final String? customerPhone;
  final String? customerEmail;
  final String? deliveryAddress;
  final String? specialInstructions;
  final double subtotal;
  final double taxAmount;
  final double totalAmount;
  final DateTime orderDate;
  final DateTime? completedTime;
  final List<CartItem> orderItems;

  const Order({
    required this.id,
    required this.orderNumber,
    required this.orderType,
    required this.status,
    required this.paymentStatus,
    required this.paymentMethod,
    required this.customerName,
    this.customerPhone,
    this.customerEmail,
    this.deliveryAddress,
    this.specialInstructions,
    required this.subtotal,
    required this.taxAmount,
    required this.totalAmount,
    required this.orderDate,
    this.completedTime,
    required this.orderItems,
  });

  factory Order.fromJson(Map<String, dynamic> json) {
    return Order(
      id: json['id'] ?? '',
      orderNumber: json['order_number'] ?? '',
      orderType: json['order_type'] ?? 'takeaway',
      status: json['status'] ?? 'pending',
      paymentStatus: json['payment_status'] ?? 'pending',
      paymentMethod: json['payment_method'] ?? 'cash',
      customerName: json['customer_name'] ?? '',
      customerPhone: json['customer_phone'],
      customerEmail: json['customer_email'],
      deliveryAddress: json['delivery_address'],
      specialInstructions: json['special_instructions'],
      subtotal: (json['subtotal'] ?? 0).toDouble(),
      taxAmount: (json['tax_amount'] ?? 0).toDouble(),
      totalAmount: (json['total_amount'] ?? 0).toDouble(),
      orderDate: json['order_date'] != null 
        ? DateTime.parse(json['order_date']) 
        : DateTime.now(),
      completedTime: json['completed_time'] != null 
        ? DateTime.parse(json['completed_time']) 
        : null,
      orderItems: json['order_items'] is List
        ? (json['order_items'] as List).map((item) => CartItem.fromJson(item)).toList()
        : [],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'order_number': orderNumber,
      'order_type': orderType,
      'status': status,
      'payment_status': paymentStatus,
      'payment_method': paymentMethod,
      'customer_name': customerName,
      'customer_phone': customerPhone,
      'customer_email': customerEmail,
      'delivery_address': deliveryAddress,
      'special_instructions': specialInstructions,
      'subtotal': subtotal,
      'tax_amount': taxAmount,
      'total_amount': totalAmount,
      'order_date': orderDate.toIso8601String(),
      'completed_time': completedTime?.toIso8601String(),
      'order_items': orderItems.map((item) => item.toJson()).toList(),
    };
  }

  bool get isCompleted => status == 'completed';
  bool get isPending => status == 'pending';
  bool get isCancelled => status == 'cancelled';
  bool get isPaid => paymentStatus == 'paid';
}

// User model
class User {
  final String id;
  final String email;
  final String firstName;
  final String lastName;
  final String? phone;
  final DateTime? dateOfBirth;
  final int loyaltyPoints;
  final bool isAdmin;
  final bool isActive;
  final DateTime createdAt;
  final DateTime updatedAt;

  const User({
    required this.id,
    required this.email,
    required this.firstName,
    required this.lastName,
    this.phone,
    this.dateOfBirth,
    this.loyaltyPoints = 0,
    this.isAdmin = false,
    this.isActive = true,
    required this.createdAt,
    required this.updatedAt,
  });

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['id'] ?? '',
      email: json['email'] ?? '',
      firstName: json['first_name'] ?? '',
      lastName: json['last_name'] ?? '',
      phone: json['phone'],
      dateOfBirth: json['date_of_birth'] != null 
        ? DateTime.parse(json['date_of_birth']) 
        : null,
      loyaltyPoints: json['loyalty_points'] ?? 0,
      isAdmin: json['is_admin'] ?? false,
      isActive: json['is_active'] ?? true,
      createdAt: json['created_at'] != null 
        ? DateTime.parse(json['created_at']) 
        : DateTime.now(),
      updatedAt: json['updated_at'] != null 
        ? DateTime.parse(json['updated_at']) 
        : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'email': email,
      'first_name': firstName,
      'last_name': lastName,
      'phone': phone,
      'date_of_birth': dateOfBirth?.toIso8601String(),
      'loyalty_points': loyaltyPoints,
      'is_admin': isAdmin,
      'is_active': isActive,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  String get fullName => '$firstName $lastName';
}
