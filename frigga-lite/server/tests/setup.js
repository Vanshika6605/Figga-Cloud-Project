import { afterAll, beforeAll, beforeEach } from '@jest/globals';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connect, disconnect } from '../src/config/db.js';
import { CheckResult } from '../src/models/CheckResult.js';
import { CostLog } from '../src/models/CostLog.js';
import { Incident } from '../src/models/Incident.js';
import { Service } from '../src/models/Service.js';
import { User } from '../src/models/User.js';

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connect(mongoServer.getUri());
  await Promise.all([
    User.syncIndexes(),
    Service.syncIndexes(),
    CheckResult.syncIndexes(),
    Incident.syncIndexes(),
    CostLog.syncIndexes(),
  ]);
}, 60000);

beforeEach(async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});
