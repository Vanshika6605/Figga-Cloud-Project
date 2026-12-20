process.env.NODE_ENV = 'test';
process.env.ENABLE_WORKER = 'false';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars';
process.env.JWT_EXPIRES_IN = '1d';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/frigga-lite-test';
