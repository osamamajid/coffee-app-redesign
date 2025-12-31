import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import 'coffee_item.dart';

class CartManager {
  static final CartManager _instance = CartManager._internal();
  factory CartManager() => _instance;
  CartManager._internal();

  final ValueNotifier<List<CartItem>> _cartItemsNotifier = ValueNotifier([]);
  ValueNotifier<List<CartItem>> get cartItemsNotifier => _cartItemsNotifier;

  final ValueNotifier<Map<String, dynamic>> _cartSummaryNotifier = ValueNotifier({
    'total_items': 0,
    'total_quantity': 0,
    'subtotal': 0.0,
  });
  ValueNotifier<Map<String, dynamic>> get cartSummaryNotifier => _cartSummaryNotifier;

  static const String _baseUrl = 'http://localhost:3000/api';

  // Initialize cart by loading from backend
  void initializeCart() {
    loadCart();
  }

  // Load cart from backend
  Future<void> loadCart() async {
    try {
      final response = await http.get(Uri.parse('$_baseUrl/cart'));

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        if (jsonResponse['success'] == true) {
          final cartData = jsonResponse['data'];
          final cartItems = (cartData['cart_items'] as List)
              .map((item) => CartItem.fromJson(item))
              .toList();
          
          _cartItemsNotifier.value = cartItems;
          _updateCartSummary(cartData['summary']);
        }
      }
    } catch (e) {
      debugPrint('Error loading cart: $e');
      // Load empty cart if backend fails
      _cartItemsNotifier.value = [];
      _updateCartSummary({'total_items': 0, 'total_quantity': 0, 'subtotal': 0.0});
    }
  }

  // Add item to cart
  Future<bool> addToCart(CoffeeItem item, {int quantity = 1}) async {
    try {
      final response = await http.post(
        Uri.parse('$_baseUrl/cart'),
        headers: {'Content-Type': 'application/json'},
        body: json.encode({
          'product_id': item.id,
          'quantity': quantity,
        }),
      );

      if (response.statusCode == 201) {
        final jsonResponse = json.decode(response.body);
        if (jsonResponse['success'] == true) {
          // Reload cart to get updated state
          await loadCart();
          return true;
        }
      }
      return false;
    } catch (e) {
      debugPrint('Error adding to cart: $e');
      // Fallback to local addition
      _addToCartLocally(item, quantity);
      return false;
    }
  }

  // Update cart item quantity
  Future<bool> updateCartItem(int cartItemId, int quantity) async {
    try {
      final response = await http.put(
        Uri.parse('$_baseUrl/cart/$cartItemId'),
        headers: {'Content-Type': 'application/json'},
        body: json.encode({'quantity': quantity}),
      );

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        if (jsonResponse['success'] == true) {
          // Reload cart to get updated state
          await loadCart();
          return true;
        }
      }
      return false;
    } catch (e) {
      debugPrint('Error updating cart item: $e');
      // Fallback to local update
      _updateCartItemLocally(cartItemId, quantity);
      return false;
    }
  }

  // Remove item from cart
  Future<bool> removeFromCart(int cartItemId) async {
    try {
      final response = await http.delete(Uri.parse('$_baseUrl/cart/$cartItemId'));

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        if (jsonResponse['success'] == true) {
          // Reload cart to get updated state
          await loadCart();
          return true;
        }
      }
      return false;
    } catch (e) {
      debugPrint('Error removing from cart: $e');
      // Fallback to local removal
      _removeFromCartLocally(cartItemId);
      return false;
    }
  }

  // Clear entire cart
  Future<bool> clearCart() async {
    try {
      final response = await http.delete(Uri.parse('$_baseUrl/cart'));

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        if (jsonResponse['success'] == true) {
          _cartItemsNotifier.value = [];
          _updateCartSummary({'total_items': 0, 'total_quantity': 0, 'subtotal': 0.0});
          return true;
        }
      }
      return false;
    } catch (e) {
      debugPrint('Error clearing cart: $e');
      // Fallback to local clear
      _cartItemsNotifier.value = [];
      _updateCartSummary({'total_items': 0, 'total_quantity': 0, 'subtotal': 0.0});
      return false;
    }
  }

  // Validate cart items
  Future<Map<String, dynamic>> validateCart() async {
    try {
      final response = await http.post(
        Uri.parse('$_baseUrl/cart/validate'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        if (jsonResponse['success'] == true) {
          return jsonResponse['data'];
        }
      }
    } catch (e) {
      debugPrint('Error validating cart: $e');
    }
    
    // Return local validation if API fails
    return _validateCartLocally();
  }

  // Get cart summary
  Future<Map<String, dynamic>> getCartSummary() async {
    try {
      final response = await http.get(Uri.parse('$_baseUrl/cart/summary'));

      if (response.statusCode == 200) {
        final jsonResponse = json.decode(response.body);
        if (jsonResponse['success'] == true) {
          return jsonResponse['data'];
        }
      }
    } catch (e) {
      debugPrint('Error getting cart summary: $e');
    }
    
    return _cartSummaryNotifier.value;
  }

  // Helper methods for local operations (fallback)
  void _addToCartLocally(CoffeeItem item, int quantity) {
    final currentItems = List<CartItem>.from(_cartItemsNotifier.value);
    
    // Check if item already exists in cart
    final existingIndex = currentItems.indexWhere(
      (cartItem) => cartItem.product.id == item.id
    );
    
    if (existingIndex != -1) {
      // Update existing item
      final updatedItem = currentItems[existingIndex].copyWith(
        quantity: currentItems[existingIndex].quantity + quantity,
      );
      currentItems[existingIndex] = updatedItem;
    } else {
      // Add new item
      final now = DateTime.now();
      final newCartItem = CartItem(
        id: DateTime.now().millisecondsSinceEpoch,
        product: item,
        quantity: quantity,
        createdAt: now,
        updatedAt: now,
        totalPrice: item.price * quantity,
      );
      currentItems.add(newCartItem);
    }
    
    _cartItemsNotifier.value = currentItems;
    _updateCartSummaryLocally();
  }

  void _updateCartItemLocally(int cartItemId, int quantity) {
    final currentItems = List<CartItem>.from(_cartItemsNotifier.value);
    final index = currentItems.indexWhere((item) => item.id == cartItemId);
    
    if (index != -1) {
      if (quantity == 0) {
        currentItems.removeAt(index);
      } else {
        final updatedItem = currentItems[index].copyWith(
          quantity: quantity,
          totalPrice: currentItems[index].product.price * quantity,
        );
        currentItems[index] = updatedItem;
      }
      _cartItemsNotifier.value = currentItems;
      _updateCartSummaryLocally();
    }
  }

  void _removeFromCartLocally(int cartItemId) {
    final currentItems = List<CartItem>.from(_cartItemsNotifier.value);
    currentItems.removeWhere((item) => item.id == cartItemId);
    _cartItemsNotifier.value = currentItems;
    _updateCartSummaryLocally();
  }

  Map<String, dynamic> _validateCartLocally() {
    final items = _cartItemsNotifier.value;
    final validItems = <CartItem>[];
    final invalidItems = <Map<String, dynamic>>[];
    
    for (final item in items) {
      if (item.product.isAvailable && item.product.stockQuantity >= item.quantity) {
        validItems.add(item);
      } else {
        invalidItems.add({
          'cart_item': item,
          'error': item.product.isAvailable ? 'Insufficient stock' : 'Product not available'
        });
      }
    }
    
    final subtotal = validItems.fold(0.0, (sum, item) => sum + item.totalPrice);
    
    return {
      'valid_items': validItems,
      'invalid_items': invalidItems,
      'summary': {
        'total_items': items.length,
        'valid_items': validItems.length,
        'invalid_items': invalidItems.length,
        'subtotal': subtotal,
      },
      'is_valid': invalidItems.isEmpty,
    };
  }

  void _updateCartSummary(Map<String, dynamic> summary) {
    _cartSummaryNotifier.value = {
      'total_items': summary['total_items'] ?? 0,
      'total_quantity': summary['total_quantity'] ?? 0,
      'subtotal': (summary['subtotal'] ?? 0.0).toDouble(),
    };
  }

  void _updateCartSummaryLocally() {
    final items = _cartItemsNotifier.value;
    final totalItems = items.length;
    final totalQuantity = items.fold(0, (sum, item) => sum + item.quantity);
    final subtotal = items.fold(0.0, (sum, item) => sum + item.totalPrice);
    
    _cartSummaryNotifier.value = {
      'total_items': totalItems,
      'total_quantity': totalQuantity,
      'subtotal': subtotal,
    };
  }

  // Convenience methods
  bool get isEmpty => _cartItemsNotifier.value.isEmpty;
  int get itemCount => _cartItemsNotifier.value.length;
  int get totalQuantity => _cartSummaryNotifier.value['total_quantity'] ?? 0;
  double get subtotal => _cartSummaryNotifier.value['subtotal'] ?? 0.0;
  double get totalPrice => subtotal; // Tax calculation should be done at order creation

  // Get item by product ID
  CartItem? getItemByProductId(int productId) {
    try {
      return _cartItemsNotifier.value.firstWhere(
        (item) => item.product.id == productId,
      );
    } catch (e) {
      return null;
    }
  }

  // Check if product is in cart
  bool isInCart(int productId) {
    return getItemByProductId(productId) != null;
  }

  // Get cart items as list of products (for compatibility with existing code)
  List<CoffeeItem> get cartProducts {
    return _cartItemsNotifier.value.map((cartItem) => cartItem.product).toList();
  }

  // Get quantity of specific product
  int getProductQuantity(int productId) {
    final item = getItemByProductId(productId);
    return item?.quantity ?? 0;
  }
}
