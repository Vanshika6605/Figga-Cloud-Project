import { describe, expect, test } from '@jest/globals';
import { isSafeUrl } from '../../src/domain/urlGuard.js';

describe('isSafeUrl SSRF guard', () => {
  test('allows normal public http and https URLs', () => {
    expect(isSafeUrl('https://api.example.com/health', 'production')).toBe(true);
    expect(isSafeUrl('http://status.github.com', 'test')).toBe(true);
  });

  test('rejects localhost, 127.0.0.1, 0.0.0.0, and ::1 outside development', () => {
    expect(isSafeUrl('http://localhost:5000/health', 'production')).toBe(false);
    expect(isSafeUrl('http://127.0.0.1:8080/api', 'production')).toBe(false);
    expect(isSafeUrl('http://0.0.0.0:3000', 'production')).toBe(false);
    expect(isSafeUrl('http://[::1]:3000/health', 'production')).toBe(false);
  });

  test('rejects private IPv4 ranges (10.x, 172.16-31.x, 192.168.x, 169.254.x)', () => {
    expect(isSafeUrl('http://10.0.0.1/internal', 'production')).toBe(false);
    expect(isSafeUrl('http://172.16.0.1/admin', 'production')).toBe(false);
    expect(isSafeUrl('http://172.31.255.254/admin', 'production')).toBe(false);
    expect(isSafeUrl('http://192.168.1.10/metrics', 'production')).toBe(false);
    expect(isSafeUrl('http://169.254.169.254/latest/meta-data/', 'production')).toBe(false);
  });

  test('allows public 172.15.x and 172.32.x IPv4 addresses', () => {
    expect(isSafeUrl('http://172.15.0.1/health', 'production')).toBe(true);
    expect(isSafeUrl('http://172.32.0.1/health', 'production')).toBe(true);
  });

  test('allows localhost and private hosts when nodeEnv is development', () => {
    expect(isSafeUrl('http://localhost:3000/health', 'development')).toBe(true);
    expect(isSafeUrl('http://127.0.0.1:5000/health', 'development')).toBe(true);
    expect(isSafeUrl('http://192.168.1.10/health', 'development')).toBe(true);
  });

  test('rejects non-http/https protocols and invalid URLs', () => {
    expect(isSafeUrl('ftp://example.com/file', 'development')).toBe(false);
    expect(isSafeUrl('file:///etc/passwd', 'development')).toBe(false);
    expect(isSafeUrl('not-a-url', 'production')).toBe(false);
  });
});
