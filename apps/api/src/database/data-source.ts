import { types } from 'pg';
import { DataSource } from 'typeorm';

// A `date` is a calendar day, not an instant: keep the text PostgreSQL sends instead of a local-time Date.
// The array type (oid 1182) is missing from the driver's list of known types, hence the cast.
const DATE_ARRAY_OID = 1182 as Parameters<typeof types.setTypeParser>[0];
types.setTypeParser(types.builtins.DATE, (value: string) => value);
types.setTypeParser(DATE_ARRAY_OID, (value: string) => (value === '{}' ? [] : value.slice(1, -1).split(',')));

/** TypeORM gives us the pool, transactions and query runners; there are no entities, queries are SQL. */
export function createDataSource(url: string, poolSize = 10): DataSource {
  return new DataSource({
    type: 'postgres',
    url,
    entities: [],
    synchronize: false,
    migrationsRun: false,
    logging: false,
    applicationName: 'ascend-api',
    extra: { max: poolSize, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 },
  });
}
