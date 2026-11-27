import type { DatabaseSync } from 'node:sqlite';
import type { AppConfig } from './config.js';

export interface AppBindings {
  Variables: {
    userId: string;
  };
}

export interface AppDeps {
  db: DatabaseSync;
  config: AppConfig;
}
