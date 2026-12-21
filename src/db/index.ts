import { RaizDigitalDatabase } from './database';

let databasePromise: Promise<RaizDigitalDatabase> | null = null;

export async function openDatabase(name = 'raiz-digital'): Promise<RaizDigitalDatabase> {
  const database = new RaizDigitalDatabase(name);
  await database.open();
  return database;
}

export function getDatabase(): Promise<RaizDigitalDatabase> {
  if (!databasePromise) {
    databasePromise = openDatabase().catch(error => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

export async function closeDatabase(): Promise<void> {
  if (!databasePromise) return;
  const database = await databasePromise;
  databasePromise = null;
  database.close();
}

export { RaizDigitalDatabase } from './database';
export * from './schema';
export * from './storage';
