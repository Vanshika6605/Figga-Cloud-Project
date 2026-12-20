export default {
  testEnvironment: 'node',
  transform: {},
  setupFiles: ['./tests/env.js'],
  setupFilesAfterEnv: ['./tests/setup.js'],
  collectCoverageFrom: ['src/domain/**/*.js', 'src/services/**/*.js'],
  coverageThreshold: {
    './src/domain/': {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
    './src/services/': {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
  },
};
