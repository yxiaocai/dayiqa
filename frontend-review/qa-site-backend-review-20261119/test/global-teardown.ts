import { TEST_BASE_DATABASE_URL } from './env';
import { adminExec, dbNameOf, dropDatabase } from './db-isolation';

/** 跑完删除本次运行专属的数据库（QA_TEST_KEEP_DB=1 可保留，便于排查） */
export default async function globalTeardown() {
  const url = process.env.QA_TEST_RUN_DATABASE_URL;
  if (!url || process.env.QA_TEST_KEEP_DB === '1') return;
  await adminExec(TEST_BASE_DATABASE_URL, (p) => dropDatabase(p, dbNameOf(url)));
}
