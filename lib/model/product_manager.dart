import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import 'coffee_item.dart';

class ApiResponse<T> {
  final bool success;
  final T? data;
  final String? error;
  final String? message;

  ApiResponse({
    required this.success,
    this.data,
    this.error,
    this.message,
  });

  factory ApiResponse.fromJson(Map<String, dynamic> json, T Function(dynamic) fromJsonT) {
    return ApiResponse(
      success: json['success'] ?? false,
      data: json['data'] != null ? fromJsonT(json['data']) : null,
      error: json['error'],
      message: json['message'],
    );
  }
}

class ApiListResponse<T> {
  final bool success;
  final List<T> data;
  final String? error;
  final String? message;
  final Map<String, dynamic>? pagination;

  ApiListResponse({
    required this.success,
    required this.data,
    this.error,
    this.message,
    this.pagination,
  });

  factory ApiListResponse.fromJson(Map<String, dynamic> json, T Function(dynamic) fromJsonT) {
    return ApiListResponse(
      success: json['success'] ?? false,
      data: (json['data'] as List?)?.map((item) => fromJsonT(item)).toList() ?? [],
      error: json['error'],
      message: json['message'],
      pagination: json['pagination'],
    );
  }
}

class SaleRecord {
  final String id;
  final List<CoffeeItem> items;
  final double totalPrice;
  final DateTime date;

  SaleRecord({
    required this.id,
    required this.items,
    required this.totalPrice,
    required this.date,
  });
}

class ProductManager {
  static final ProductManager _instance = ProductManager._internal();
  factory ProductManager() => _instance;

  ProductManager._internal() {
    _itemsNotifier.value = [];
  }

  final ValueNotifier<List<CoffeeItem>> _itemsNotifier = ValueNotifier([]);
  ValueNotifier<List<CoffeeItem>> get itemsNotifier => _itemsNotifier;

  final ValueNotifier<List<SaleRecord>> _salesNotifier = ValueNotifier([]);
  ValueNotifier<List<SaleRecord>> get salesNotifier => _salesNotifier;

  static const String _baseUrl = 'http://localhost:3000/api';

  // Fetch products from backend with advanced filtering
  Future<void> loadProducts({
    int page = 1,
    int limit = 20,
    String? category,
    String? search,
    double? minPrice,
    double? maxPrice,
    bool featured = false,
    bool available = true,
    String sortBy = 'name',
    String sortOrder = 'asc',
  }) async {
    try {
      // Build query parameters
      final queryParams = <String, String>{
        'page': page.toString(),
        'limit': limit.toString(),
        'sortBy': sortBy,
        'sortOrder': sortOrder,
      };

      if (category != null) queryParams['category'] = category;
      if (search != null && search.isNotEmpty) queryParams['search'] = search;
      if (minPrice != null) queryParams['minPrice'] = minPrice.toString();
      if (maxPrice != null) queryParams['maxPrice'] = maxPrice.toString();
      if (featured) queryParams['featured'] = 'true';
      if (available) queryParams['available'] = 'true';

      final uri = Uri.parse('$_baseUrl/products').replace(queryParameters: queryParams);
      final response = await http.get(uri);

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiListResponse.fromJson(
          jsonResponse,
          (json) => CoffeeItem.fromJson(json),
        );

        if (apiResponse.success) {
          _itemsNotifier.value = apiResponse.data;
        } else {
          debugPrint('Failed to load products: ${apiResponse.error}');
          _loadFallbackProducts();
        }
      } else {
        debugPrint('Failed to load products: ${response.statusCode}');
        _loadFallbackProducts();
      }
    } catch (e) {
      debugPrint('Error loading products: $e');
      _loadFallbackProducts();
    }
  }

  // Fallback products if backend is not available
  void _loadFallbackProducts() {
    final now = DateTime.now();
    _itemsNotifier.value = [
      CoffeeItem(
        id: 1,
        name: 'Banana',
        imagePath: 'assets/Banana.png',
        price: 4.50,
        description:
            'A delicious banana flavored treat, perfect for a quick energy boost.',
        category: 'Snacks',
        createdAt: now,
        updatedAt: now,
      ),
      CoffeeItem(
        id: 2,
        name: 'Brownie Island',
        imagePath: 'assets/Brownie Island.png',
        price: 5.50,
        description:
            'Rich chocolate brownie topped with premium ingredients. A chocolate lover\'s dream.',
        category: 'Cake',
        createdAt: now,
        updatedAt: now,
      ),
      CoffeeItem(
        id: 3,
        name: 'Chocolate',
        imagePath: 'assets/Chocolate.png',
        price: 4.00,
        description: 'Classic chocolate delight. Smooth, creamy, and satisfying.',
        category: 'Coffee',
        createdAt: now,
        updatedAt: now,
      ),
      CoffeeItem(
        id: 4,
        name: 'Salted Caramel',
        imagePath: 'assets/Salted Caramel.png',
        price: 5.00,
        description: 'The perfect balance of sweet and salty caramel flavors.',
        category: 'Coffee',
        createdAt: now,
        updatedAt: now,
      ),
      CoffeeItem(
        id: 5,
        name: 'Strawberry',
        imagePath: 'assets/Strawberry.png',
        price: 4.50,
        description:
            'Fresh strawberry flavor that brings a taste of summer to your day.',
        category: 'Snacks',
        createdAt: now,
        updatedAt: now,
      ),
    ];
  }

  // Add new product (admin function)
  Future<bool> addItem(CoffeeItem item) async {
    try {
      final response = await http.post(
        Uri.parse('$_baseUrl/products'),
        headers: {'Content-Type': 'application/json'},
        body: json.encode(item.toJson()),
      );

      if (response.statusCode == 201) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiResponse.fromJson(
          jsonResponse,
          (json) => CoffeeItem.fromJson(json),
        );

        if (apiResponse.success && apiResponse.data != null) {
          final current = List<CoffeeItem>.from(_itemsNotifier.value);
          current.add(apiResponse.data!);
          _itemsNotifier.value = current;
          return true;
        }
      }
      return false;
    } catch (e) {
      debugPrint('Error adding item: $e');
      return false;
    }
  }

  // Update existing product (admin function)
  Future<bool> updateItem(CoffeeItem item) async {
    try {
      final response = await http.put(
        Uri.parse('$_baseUrl/products/${item.id}'),
        headers: {'Content-Type': 'application/json'},
        body: json.encode(item.toJson()),
      );

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiResponse.fromJson(
          jsonResponse,
          (json) => CoffeeItem.fromJson(json),
        );

        if (apiResponse.success && apiResponse.data != null) {
          final current = List<CoffeeItem>.from(_itemsNotifier.value);
          final index = current.indexWhere((product) => product.id == item.id);
          if (index != -1) {
            current[index] = apiResponse.data!;
            _itemsNotifier.value = current;
          }
          return true;
        }
      }
      return false;
    } catch (e) {
      debugPrint('Error updating item: $e');
      return false;
    }
  }

  // Remove product (admin function)
  Future<bool> removeItem(CoffeeItem item) async {
    try {
      final response = await http.delete(
        Uri.parse('$_baseUrl/products/${item.id}'),
      );

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        if (jsonResponse['success'] == true) {
          final current = List<CoffeeItem>.from(_itemsNotifier.value);
          current.remove(item);
          _itemsNotifier.value = current;
          return true;
        }
      }
      return false;
    } catch (e) {
      debugPrint('Error removing item: $e');
      return false;
    }
  }

  // Record sale (create order)
  Future<bool> recordSale(List<CoffeeItem> items, {
    String orderType = 'takeaway',
    String paymentMethod = 'cash',
    String customerName = 'Guest',
    String? customerPhone,
    String? specialInstructions,
  }) async {
    double total = items.fold(0, (sum, item) => sum + item.price);
    final sale = SaleRecord(
      id: DateTime.now().millisecondsSinceEpoch.toString(),
      items: List.from(items),
      totalPrice: total,
      date: DateTime.now(),
    );

    try {
      final orderData = {
        'order_type': orderType,
        'customer_name': customerName,
        'customer_phone': customerPhone,
        'special_instructions': specialInstructions,
        'items': items.map((item) => {
          'product_id': item.id,
          'quantity': 1,
          'customizations': {},
          'notes': '',
        }).toList(),
      };

      final response = await http.post(
        Uri.parse('$_baseUrl/orders'),
        headers: {'Content-Type': 'application/json'},
        body: json.encode(orderData),
      );

      if (response.statusCode == 201) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiResponse.fromJson(
          jsonResponse,
          (json) => json, // Order data
        );

        if (apiResponse.success) {
          final currentSales = List<SaleRecord>.from(_salesNotifier.value);
          currentSales.insert(0, sale);
          _salesNotifier.value = currentSales;
          return true;
        }
      }
      return false;
    } catch (e) {
      debugPrint('Error recording sale: $e');
      // Still record locally even if API fails
      final currentSales = List<SaleRecord>.from(_salesNotifier.value);
      currentSales.insert(0, sale);
      _salesNotifier.value = currentSales;
      return false;
    }
  }

  // Get featured products
  Future<List<CoffeeItem>> getFeaturedProducts() async {
    try {
      final response = await http.get(Uri.parse('$_baseUrl/products/featured/list'));

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiListResponse.fromJson(
          jsonResponse,
          (json) => CoffeeItem.fromJson(json),
        );

        if (apiResponse.success) {
          return apiResponse.data;
        }
      }
    } catch (e) {
      debugPrint('Error fetching featured products: $e');
    }
    return [];
  }

  // Get popular products
  Future<List<CoffeeItem>> getPopularProducts() async {
    try {
      final response = await http.get(Uri.parse('$_baseUrl/products/popular/list'));

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiListResponse.fromJson(
          jsonResponse,
          (json) => CoffeeItem.fromJson(json),
        );

        if (apiResponse.success) {
          return apiResponse.data;
        }
      }
    } catch (e) {
      debugPrint('Error fetching popular products: $e');
    }
    return [];
  }

  // Get product by ID
  Future<CoffeeItem?> getProductById(int id) async {
    try {
      final response = await http.get(Uri.parse('$_baseUrl/products/$id'));

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiResponse.fromJson(
          jsonResponse,
          (json) => CoffeeItem.fromJson(json),
        );

        if (apiResponse.success && apiResponse.data != null) {
          return apiResponse.data!;
        }
      }
    } catch (e) {
      debugPrint('Error fetching product: $e');
    }
    return null;
  }

  // Search products
  Future<List<CoffeeItem>> searchProducts(String query) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/products?search=${Uri.encodeComponent(query)}'),
      );

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiListResponse.fromJson(
          jsonResponse,
          (json) => CoffeeItem.fromJson(json),
        );

        if (apiResponse.success) {
          return apiResponse.data;
        }
      }
    } catch (e) {
      debugPrint('Error searching products: $e');
    }
    return [];
  }

  // Filter products by category
  Future<List<CoffeeItem>> getProductsByCategory(String category) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/products?category=${Uri.encodeComponent(category)}'),
      );

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        final apiResponse = ApiListResponse.fromJson(
          jsonResponse,
          (json) => CoffeeItem.fromJson(json),
        );

        if (apiResponse.success) {
          return apiResponse.data;
        }
      }
    } catch (e) {
      debugPrint('Error fetching products by category: $e');
    }
    return [];
  }
}
