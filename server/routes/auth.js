const express = require('express');
const { body } = require('express-validator');
const validate = require('../utils/validate');
const { authenticate } = require('../middleware/auth');
const {
    login,
    me,
    requestSignupOtp,
    register,
    requestResetOtp,
    resetPassword,
    changePassword,
    requestAccountResetOtp,
    resetAccountPasswordWithOtp,
    updateProfile,
} = require('../controllers/authController');

const router = express.Router();

const wmsuEmailRule = body('email')
    .isString()
    .trim()
    .isEmail()
    .isLength({ max: 150 })
    .withMessage('A valid email is required.')
    .bail()
    .custom((value) => String(value).trim().toLowerCase().endsWith('@wmsu.edu.ph'))
    .withMessage('Use your @wmsu.edu.ph email address.');

const otpRule = body('otp')
    .isString()
    .trim()
    .matches(/^\d{6}$/)
    .withMessage('Enter the 6-digit verification code.');

router.post(
    '/login',
    validate([
        body('email').isString().trim().notEmpty().withMessage('Email is required.'),
        body('password').isString().notEmpty().withMessage('Password is required.'),
    ]),
    login
);
router.get('/me', authenticate, me);

router.post(
    '/register/request-otp',
    validate([
        wmsuEmailRule,
        body('role').optional().isIn(['student', 'staff']).withMessage('Role must be student or staff.'),
        body('student_id').optional({ values: 'falsy' }).isString().trim().isLength({ max: 30 }),
    ]),
    requestSignupOtp
);

router.post(
    '/register',
    validate([
        body('full_name').isString().trim().isLength({ min: 1, max: 100 }).withMessage('Full name is required (100 characters max).'),
        wmsuEmailRule,
        body('password').isString().isLength({ min: 6, max: 72 }).withMessage('Password must be 6 to 72 characters.'),
        body('role').isIn(['student', 'staff']).withMessage('Role must be student or staff.'),
        body('student_id').if(body('role').equals('student')).isString().trim().isLength({ min: 1, max: 30 }).withMessage('Student ID is required (30 characters max).'),
        body('course').if(body('role').equals('student')).isString().trim().isLength({ min: 1, max: 100 }).withMessage('Course is required (100 characters max).'),
        body('college').optional({ values: 'falsy' }).isString().trim().isLength({ max: 150 }).withMessage('College / office is limited to 150 characters.'),
        body('dept').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }).withMessage('Department is limited to 100 characters.'),
        body('title').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }).withMessage('Title is limited to 100 characters.'),
        otpRule,
    ]),
    register
);

router.post(
    '/forgot-password/request-otp',
    validate([wmsuEmailRule]),
    requestResetOtp
);

router.post(
    '/forgot-password/reset',
    validate([
        wmsuEmailRule,
        otpRule,
        body('new_password').isString().isLength({ min: 6, max: 72 }).withMessage('New password must be 6 to 72 characters.'),
    ]),
    resetPassword
);

router.patch(
    '/password',
    authenticate,
    validate([
        body('current_password').isString().notEmpty().withMessage('Current password is required.'),
        body('new_password').isString().isLength({ min: 6, max: 72 }).withMessage('New password must be 6 to 72 characters.'),
    ]),
    changePassword
);

router.post('/password/request-otp', authenticate, requestAccountResetOtp);

router.post(
    '/password/reset-otp',
    authenticate,
    validate([
        otpRule,
        body('new_password').isString().isLength({ min: 6, max: 72 }).withMessage('New password must be 6 to 72 characters.'),
    ]),
    resetAccountPasswordWithOtp
);

router.patch(
    '/profile',
    authenticate,
    validate([
        body('full_name').optional().isString().trim().isLength({ min: 1, max: 100 }).withMessage('Full name must be 1 to 100 characters.'),
        body('college').optional().isString().trim().isLength({ max: 150 }).withMessage('College / office is limited to 150 characters.'),
        body('dept').optional().isString().trim().isLength({ max: 100 }).withMessage('Department is limited to 100 characters.'),
        body('title').optional().isString().trim().isLength({ max: 100 }).withMessage('Title is limited to 100 characters.'),
        body('bio').optional().isString().trim().isLength({ max: 1000 }).withMessage('Bio is limited to 1000 characters.'),
    ]),
    updateProfile
);

module.exports = router;
