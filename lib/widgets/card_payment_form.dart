import 'package:flutter/material.dart';
import 'dart:math';

class CardPaymentForm extends StatefulWidget {
  final double amount;
  final Function(Map<String, dynamic> paymentData) onPaymentComplete;
  final VoidCallback? onCancel;

  const CardPaymentForm({
    super.key,
    required this.amount,
    required this.onPaymentComplete,
    this.onCancel,
  });

  @override
  State<CardPaymentForm> createState() => _CardPaymentFormState();
}

class _CardPaymentFormState extends State<CardPaymentForm>
    with SingleTickerProviderStateMixin {
  final _formKey = GlobalKey<FormState>();
  final _cardNumberController = TextEditingController();
  final _expiryController = TextEditingController();
  final _cvvController = TextEditingController();
  final _holderNameController = TextEditingController();
  
  late AnimationController _animationController;
  late Animation<Offset> _slideAnimation;
  late Animation<double> _scaleAnimation;
  
  CardType _cardType = CardType.unknown;
  bool _isProcessing = false;
  String _errorMessage = '';

  @override
  void initState() {
    super.initState();
    _animationController = AnimationController(
      duration: const Duration(milliseconds: 600),
      vsync: this,
    );
    
    _slideAnimation = Tween<Offset>(
      begin: const Offset(0, 1),
      end: Offset.zero,
    ).animate(CurvedAnimation(parent: _animationController, curve: Curves.easeOut));
    
    _scaleAnimation = Tween<double>(
      begin: 0.8,
      end: 1.0,
    ).animate(CurvedAnimation(parent: _animationController, curve: Curves.elasticOut));
    
    _animationController.forward();
  }

  @override
  void dispose() {
    _cardNumberController.dispose();
    _expiryController.dispose();
    _cvvController.dispose();
    _holderNameController.dispose();
    _animationController.dispose();
    super.dispose();
  }

  void _formatCardNumber(String value) {
    String formatted = value.replaceAll(RegExp(r'\D'), '');
    if (formatted.length > 16) formatted = formatted.substring(0, 16);
    
    List<String> groups = [];
    for (int i = 0; i < formatted.length; i += 4) {
      groups.add(formatted.substring(i, i + 4 > formatted.length ? formatted.length : i + 4));
    }
    
    String newValue = groups.join(' ');
    if (newValue != value) {
      _cardNumberController.value = TextEditingValue(
        text: newValue,
        selection: TextSelection.collapsed(offset: newValue.length),
      );
    }
    
    _detectCardType(formatted);
  }

  void _formatExpiry(String value) {
    String formatted = value.replaceAll(RegExp(r'\D'), '');
    if (formatted.length > 4) formatted = formatted.substring(0, 4);
    
    if (formatted.length >= 2) {
      formatted = '${formatted.substring(0, 2)}/${formatted.substring(2)}';
    }
    
    _expiryController.value = TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: formatted.length),
    );
  }

  void _formatCVV(String value) {
    String formatted = value.replaceAll(RegExp(r'\D'), '');
    if (formatted.length > 3) formatted = formatted.substring(0, 3);
    
    _cvvController.value = TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: formatted.length),
    );
  }

  void _detectCardType(String cardNumber) {
    CardType detectedType = CardType.unknown;
    
    if (cardNumber.startsWith('4')) {
      detectedType = CardType.visa;
    } else if (cardNumber.startsWith('5') || cardNumber.startsWith('2')) {
      detectedType = CardType.mastercard;
    } else if (cardNumber.startsWith('3')) {
      detectedType = CardType.amex;
    } else if (cardNumber.startsWith('6')) {
      detectedType = CardType.discover;
    }
    
    setState(() {
      _cardType = detectedType;
    });
  }

  bool _validateCard() {
    setState(() {
      _errorMessage = '';
    });
    
    String cardNumber = _cardNumberController.text.replaceAll(' ', '');
    String expiry = _expiryController.text;
    String cvv = _cvvController.text;
    String holderName = _holderNameController.text.trim();
    
    // Validate card number
    if (cardNumber.length < 13) {
      setState(() {
        _errorMessage = 'Please enter a valid card number';
      });
      return false;
    }
    
    // Validate expiry date
    if (expiry.length != 5 || !expiry.contains('/')) {
      setState(() {
        _errorMessage = 'Please enter a valid expiry date (MM/YY)';
      });
      return false;
    }
    
    List<String> parts = expiry.split('/');
    int month = int.parse(parts[0]);
    int year = int.parse('20${parts[1]}');
    
    if (month < 1 || month > 12) {
      setState(() {
        _errorMessage = 'Please enter a valid month (01-12)';
      });
      return false;
    }
    
    DateTime now = DateTime.now();
    DateTime expiryDate = DateTime(year, month);
    if (expiryDate.isBefore(now)) {
      setState(() {
        _errorMessage = 'Card has expired';
      });
      return false;
    }
    
    // Validate CVV
    if (cvv.length < 3) {
      setState(() {
        _errorMessage = 'Please enter a valid CVV';
      });
      return false;
    }
    
    // Validate holder name
    if (holderName.length < 2) {
      setState(() {
        _errorMessage = 'Please enter cardholder name';
      });
      return false;
    }
    
    return true;
  }

  Future<void> _processPayment() async {
    if (!_validateCard()) return;
    
    setState(() {
      _isProcessing = true;
    });
    
    // Simulate payment processing
    await Future.delayed(const Duration(seconds: 2));
    
    // Random payment result for demo
    bool paymentSuccess = Random().nextBool();
    
    setState(() {
      _isProcessing = false;
    });
    
    if (paymentSuccess) {
      Map<String, dynamic> paymentData = {
        'type': 'card',
        'cardType': _cardType.name,
        'cardNumber': _cardNumberController.text.replaceAll(' ', ''),
        'amount': widget.amount,
        'timestamp': DateTime.now().toIso8601String(),
        'status': 'completed',
      };
      
      widget.onPaymentComplete(paymentData);
    } else {
      setState(() {
        _errorMessage = 'Payment failed. Please try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return SlideTransition(
      position: _slideAnimation,
      child: ScaleTransition(
        scale: _scaleAnimation,
        child: Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                Colors.white,
                Color(0xFFF8F6F3),
              ],
            ),
            borderRadius: BorderRadius.circular(24),
            border: Border.all(
              color: Colors.white.withOpacity(0.8),
              width: 2,
            ),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withOpacity(0.1),
                blurRadius: 20,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(24),
            child: BackdropFilter(
              filter: ColorFilter.mode(
                Colors.white.withOpacity(0.1),
                BlendMode.srcATop,
              ),
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Form(
                  key: _formKey,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _buildHeader(),
                      const SizedBox(height: 20),
                      _buildCardNumberField(),
                      const SizedBox(height: 16),
                      Row(
                        children: [
                          Expanded(child: _buildExpiryField()),
                          const SizedBox(width: 16),
                          Expanded(child: _buildCVVField()),
                        ],
                      ),
                      const SizedBox(height: 16),
                      _buildHolderNameField(),
                      const SizedBox(height: 20),
                      if (_errorMessage.isNotEmpty) _buildErrorMessage(),
                      const SizedBox(height: 16),
                      _buildAmountDisplay(),
                      const SizedBox(height: 24),
                      _buildActionButtons(),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildHeader() {
    return Row(
      children: [
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [
                Color(0xFF6F4E37),
                Color(0xFF8B4513),
              ],
            ),
            borderRadius: BorderRadius.circular(16),
          ),
          child: const Icon(
            Icons.credit_card,
            color: Colors.white,
            size: 24,
          ),
        ),
        const SizedBox(width: 16),
        const Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Credit Card Payment',
                style: TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF2C1810),
                ),
              ),
              SizedBox(height: 4),
              Text(
                'Secure payment processing',
                style: TextStyle(
                  fontSize: 14,
                  color: Colors.grey,
                ),
              ),
            ],
          ),
        ),
        if (widget.onCancel != null)
          IconButton(
            onPressed: widget.onCancel,
            icon: const Icon(Icons.close, color: Colors.grey),
          ),
      ],
    );
  }

  Widget _buildCardNumberField() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Card Number',
          style: TextStyle(
            fontWeight: FontWeight.w600,
            color: Color(0xFF2C1810),
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: Colors.grey[300]!),
            color: Colors.grey[50],
          ),
          child: TextFormField(
            controller: _cardNumberController,
            keyboardType: TextInputType.number,
            onChanged: _formatCardNumber,
            decoration: InputDecoration(
              hintText: '1234 5678 9012 3456',
              prefixIcon: Padding(
                padding: const EdgeInsets.all(12),
                child: _buildCardIcon(),
              ),
              border: InputBorder.none,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 16,
                vertical: 16,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildExpiryField() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Expiry Date',
          style: TextStyle(
            fontWeight: FontWeight.w600,
            color: Color(0xFF2C1810),
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: Colors.grey[300]!),
            color: Colors.grey[50],
          ),
          child: TextFormField(
            controller: _expiryController,
            keyboardType: TextInputType.number,
            onChanged: _formatExpiry,
            decoration: const InputDecoration(
              hintText: 'MM/YY',
              prefixIcon: Icon(Icons.calendar_today, color: Colors.grey),
              border: InputBorder.none,
              contentPadding: EdgeInsets.symmetric(
                horizontal: 16,
                vertical: 16,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCVVField() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'CVV',
          style: TextStyle(
            fontWeight: FontWeight.w600,
            color: Color(0xFF2C1810),
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: Colors.grey[300]!),
            color: Colors.grey[50],
          ),
          child: TextFormField(
            controller: _cvvController,
            keyboardType: TextInputType.number,
            onChanged: _formatCVV,
            decoration: const InputDecoration(
              hintText: '123',
              prefixIcon: Icon(Icons.security, color: Colors.grey),
              border: InputBorder.none,
              contentPadding: EdgeInsets.symmetric(
                horizontal: 16,
                vertical: 16,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildHolderNameField() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Cardholder Name',
          style: TextStyle(
            fontWeight: FontWeight.w600,
            color: Color(0xFF2C1810),
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: Colors.grey[300]!),
            color: Colors.grey[50],
          ),
          child: TextFormField(
            controller: _holderNameController,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(
              hintText: 'John Doe',
              prefixIcon: Icon(Icons.person, color: Colors.grey),
              border: InputBorder.none,
              contentPadding: EdgeInsets.symmetric(
                horizontal: 16,
                vertical: 16,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCardIcon() {
    switch (_cardType) {
      case CardType.visa:
        return _buildVisaIcon();
      case CardType.mastercard:
        return _buildMastercardIcon();
      case CardType.amex:
        return _buildAmexIcon();
      case CardType.discover:
        return _buildDiscoverIcon();
      default:
        return const Icon(Icons.credit_card, color: Colors.grey);
    }
  }

  Widget _buildVisaIcon() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFF1434CB),
        borderRadius: BorderRadius.circular(4),
      ),
      child: const Text(
        'VISA',
        style: TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.bold,
          fontSize: 12,
        ),
      ),
    );
  }

  Widget _buildMastercardIcon() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFFFF6900), Color(0xFFEB001B)],
        ),
        borderRadius: BorderRadius.circular(4),
      ),
      child: const Text(
        'MC',
        style: TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.bold,
          fontSize: 12,
        ),
      ),
    );
  }

  Widget _buildAmexIcon() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFF006FCF),
        borderRadius: BorderRadius.circular(4),
      ),
      child: const Text(
        'AMEX',
        style: TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.bold,
          fontSize: 10,
        ),
      ),
    );
  }

  Widget _buildDiscoverIcon() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFFFF6008),
        borderRadius: BorderRadius.circular(4),
      ),
      child: const Text(
        'DISC',
        style: TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.bold,
          fontSize: 10,
        ),
      ),
    );
  }

  Widget _buildErrorMessage() {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.red.withOpacity(0.1),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.red.withOpacity(0.3)),
      ),
      child: Row(
        children: [
          const Icon(Icons.error, color: Colors.red, size: 20),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              _errorMessage,
              style: const TextStyle(
                color: Colors.red,
                fontSize: 14,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAmountDisplay() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [
            Color(0xFFF8F6F3),
            Color(0xFFEFE6DD),
          ],
        ),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          const Text(
            'Total Amount',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: Color(0xFF2C1810),
            ),
          ),
          Text(
            '\$${widget.amount.toStringAsFixed(2)}',
            style: const TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.bold,
              color: Color(0xFF6F4E37),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildActionButtons() {
    return Row(
      children: [
        if (widget.onCancel != null) ...[
          Expanded(
            child: OutlinedButton(
              onPressed: _isProcessing ? null : widget.onCancel,
              style: OutlinedButton.styleFrom(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                padding: const EdgeInsets.symmetric(vertical: 16),
              ),
              child: const Text(
                'Cancel',
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF6F4E37),
                ),
              ),
            ),
          ),
          const SizedBox(width: 16),
        ],
        Expanded(
          flex: 2,
          child: ElevatedButton(
            onPressed: _isProcessing ? null : _processPayment,
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF6F4E37),
              foregroundColor: Colors.white,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
              padding: const EdgeInsets.symmetric(vertical: 16),
              elevation: 4,
              shadowColor: const Color(0xFF6F4E37).withOpacity(0.3),
            ),
            child: _isProcessing
                ? const SizedBox(
                    height: 20,
                    width: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                    ),
                  )
                : const Text(
                    'Pay Now',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
          ),
        ),
      ],
    );
  }
}

enum CardType {
  visa,
  mastercard,
  amex,
  discover,
  unknown,
}