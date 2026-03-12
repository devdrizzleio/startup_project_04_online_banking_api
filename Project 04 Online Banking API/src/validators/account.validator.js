import Joi from 'joi';

// Account schemas
const createAccountSchema = Joi.object({
  initialBalance: Joi.number().min(0).max(1000000).default(0).messages({
    'number.min': 'Initial balance cannot be negative',
    'number.max': 'Initial balance cannot exceed 1,000,000'
  })
});

const transferSchema = Joi.object({
  fromAccount: Joi.string().pattern(/^ACC-\d{8}$/).required().messages({
    'string.pattern.base': 'Invalid account number format. Should be ACC-XXXXXXXX',
    'any.required': 'Source account number is required'
  }),
  toAccount: Joi.string().pattern(/^ACC-\d{8}$/).required().messages({
    'string.pattern.base': 'Invalid account number format. Should be ACC-XXXXXXXX',
    'any.required': 'Destination account number is required'
  }),
  amount: Joi.number().positive().min(0.01).max(1000000).required().messages({
    'number.positive': 'Amount must be positive',
    'number.min': 'Amount must be at least 0.01',
    'number.max': 'Amount cannot exceed 1,000,000',
    'any.required': 'Amount is required'
  }),
  description: Joi.string().max(200).optional().allow('').messages({
    'string.max': 'Description cannot exceed 200 characters'
  }),
  idempotencyKey: Joi.string().guid({ version: 'uuidv4' }).optional()
});

const accountNumberSchema = Joi.object({
  accountNumber: Joi.string().pattern(/^ACC-\d{8}$/).required().messages({
    'string.pattern.base': 'Invalid account number format. Should be ACC-XXXXXXXX',
    'any.required': 'Account number is required'
  })
});

// Validation middleware
const validateCreateAccount = (req, res, next) => {
  const { error } = createAccountSchema.validate(req.body, { abortEarly: false });
  if (error) {
    const errors = error.details.map(detail => ({
      field: detail.path.join('.'),
      message: detail.message
    }));
    return res.status(400).json({
      success: false,
      errors
    });
  }
  next();
};

const validateTransfer = (req, res, next) => {
  const { error } = transferSchema.validate(req.body, { abortEarly: false });
  if (error) {
    const errors = error.details.map(detail => ({
      field: detail.path.join('.'),
      message: detail.message
    }));
    return res.status(400).json({
      success: false,
      errors
    });
  }
  next();
};

const validateAccountNumber = (req, res, next) => {
  const { error } = accountNumberSchema.validate(
    { accountNumber: req.params.accountNumber },
    { abortEarly: false }
  );
  if (error) {
    const errors = error.details.map(detail => ({
      field: detail.path.join('.'),
      message: detail.message
    }));
    return res.status(400).json({
      success: false,
      errors
    });
  }
  next();
};

export {
  validateCreateAccount,
  validateTransfer,
  validateAccountNumber
};