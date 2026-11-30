import { Client } from 'pg';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { StoragePort } from '../src/modules/storage/storage.port';
import { encodeJpeg } from '../src/modules/vision/jpeg-encoder';
import { StorageSweepService } from '../src/modules/vision/storage-sweep.service';
import type { Signed, TestApp } from './support/app';
import { API, asRuntimeRole, browser, createTestApp, signUp, startDemo } from './support/app';

interface Slot {
  fileId: string;
  upload: { url: string; method: string; headers: Record<string, string> };
  expiresAt: string;
}

interface ImageFile {
  id: string;
  url: string;
  contentType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

interface VisionItem {
  id: string;
  caption: string;
  goalId: string | null;
  position: number;
  image: ImageFile;
}

const JPEG = encodeJpeg(48, 32, new Uint8Array(48 * 32 * 3).fill(90));

/** A file that starts like a PNG of the given size; only the header matters to the API. */
function png(width: number, height: number, length = 256): Buffer {
  const file = Buffer.alloc(length);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(file);
  file.writeUInt32BE(13, 8);
  file.write('IHDR', 12, 'latin1');
  file.writeUInt32BE(width, 16);
  file.writeUInt32BE(height, 20);
  return file;
}

describe('files and vision board', () => {
  let test: TestApp;
  let alice: Signed;
  let agent: TestAgent;

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    alice = await signUp(test);
    agent = alice.agent;
  });

  const slotFor = async (who: TestAgent, body: Buffer, contentType: string) =>
    (await who.post(`${API}/files/upload-slots`).send({ contentType, sizeBytes: body.length }).expect(201))
      .body as Slot;

  /** The browser's PUT: no cookie, only what the slot says to send. */
  const send = (slot: Slot, body: Buffer, headers = slot.upload.headers) =>
    request(test.app.getHttpServer()).put(slot.upload.url).set(headers).send(body);

  const upload = async (who: TestAgent, body = JPEG, contentType = 'image/jpeg') => {
    const slot = await slotFor(who, body, contentType);
    await send(slot, body).expect(204);
    return (await who.post(`${API}/files/${slot.fileId}/confirm`).expect(200)).body as ImageFile;
  };

  const addItem = async (who: TestAgent, extra: Record<string, unknown> = {}) => {
    const file = await upload(who);
    return (
      await who
        .post(`${API}/vision-items`)
        .send({ fileId: file.id, ...extra })
        .expect(201)
    ).body as VisionItem;
  };

  const board = async (who: TestAgent, query = '') =>
    (await who.get(`${API}/vision-items${query}`).expect(200)).body as VisionItem[];

  const read = (url: string) => request(test.app.getHttpServer()).get(url);

  describe('upload', () => {
    it('reserves a slot, takes the bytes, confirms and serves the image', async () => {
      const slot = await slotFor(agent, JPEG, 'image/jpeg');
      expect(slot.fileId).toMatch(/^[0-9a-f-]{36}$/);
      expect(slot.upload).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'image/jpeg' } });
      expect(new Date(slot.expiresAt).getTime()).toBeGreaterThan(Date.now());

      await send(slot, JPEG).expect(204);
      const file = (await agent.post(`${API}/files/${slot.fileId}/confirm`).expect(200)).body as ImageFile;
      expect(file).toMatchObject({
        id: slot.fileId,
        contentType: 'image/jpeg',
        width: 48,
        height: 32,
        sizeBytes: JPEG.length,
      });

      const served = await read(file.url).expect(200);
      expect(served.headers['content-type']).toBe('image/jpeg');
      expect(served.headers['cache-control']).toMatch(/^private, max-age=\d+, immutable$/);
      expect(Buffer.compare(served.body as Buffer, JPEG)).toBe(0);

      // Confirming again changes nothing.
      const again = (await agent.post(`${API}/files/${slot.fileId}/confirm`).expect(200)).body as ImageFile;
      expect(again).toEqual(file);
    });

    it('accepts PNG and reads its dimensions from the header', async () => {
      const file = await upload(agent, png(640, 480), 'image/png');
      expect(file).toMatchObject({ contentType: 'image/png', width: 640, height: 480 });
    });

    it('only issues slots for images within the size cap', async () => {
      const post = (body: Record<string, unknown>) => agent.post(`${API}/files/upload-slots`).send(body);
      const gif = await post({ contentType: 'image/gif', sizeBytes: 10 }).expect(422);
      expect(gif.body).toMatchObject({ code: 'validation_failed', fields: { contentType: ['isIn'] } });
      await post({ contentType: 'image/svg+xml', sizeBytes: 10 }).expect(422);
      const big = await post({ contentType: 'image/png', sizeBytes: 5 * 1024 * 1024 + 1 }).expect(422);
      expect(big.body.fields).toEqual({ sizeBytes: ['max'] });
      await post({ contentType: 'image/png', sizeBytes: 0 }).expect(422);
      await post({ contentType: 'image/png' }).expect(422);
      await post({ contentType: 'image/png', sizeBytes: 10, key: 'u/x' }).expect(422);
    });

    it('refuses an upload that is not what the slot was signed for', async () => {
      const slot = await slotFor(agent, JPEG, 'image/jpeg');
      await send(slot, Buffer.concat([JPEG, Buffer.from('x')])).expect(413);
      await send(slot, JPEG.subarray(0, 100)).expect(422);
      await send(slot, JPEG, { ...slot.upload.headers, 'Content-Type': 'image/png' }).expect(415);

      const url = new URL(slot.upload.url, 'http://localhost');
      url.searchParams.set('len', String(JPEG.length + 1));
      await request(test.app.getHttpServer())
        .put(url.pathname + url.search)
        .set(slot.upload.headers)
        .send(JPEG)
        .expect(403);

      const confirm = await agent.post(`${API}/files/${slot.fileId}/confirm`).expect(409);
      expect(confirm.body.code).toBe('file_not_uploaded');
    });

    it('rejects bytes that are not the declared image and removes them', async () => {
      const script = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const fake = await slotFor(agent, script, 'image/png');
      await send(fake, script).expect(204);
      const refused = await agent.post(`${API}/files/${fake.fileId}/confirm`).expect(422);
      expect(refused.body.code).toBe('file_invalid');
      // The object is gone, so a second confirm finds nothing to look at.
      expect((await agent.post(`${API}/files/${fake.fileId}/confirm`).expect(409)).body.code).toBe(
        'file_not_uploaded',
      );

      // A real PNG in a slot issued for JPEG: the signature decides, not the header.
      const body = png(10, 10, JPEG.length);
      const mismatched = await slotFor(agent, body, 'image/jpeg');
      await send(mismatched, body).expect(204);
      expect((await agent.post(`${API}/files/${mismatched.fileId}/confirm`).expect(422)).body.code).toBe(
        'file_invalid',
      );
    });

    it('serves an image only through a URL it signed', async () => {
      const file = await upload(agent);
      const url = new URL(file.url, 'http://localhost');
      url.searchParams.set('exp', String(Number(url.searchParams.get('exp')) + 3600));
      await read(url.pathname + url.search).expect(403);
      await read(url.pathname).expect(403);
      // The same URL twice in a row: stable, so the browser cache can keep the image.
      const [item] = [
        (await agent.post(`${API}/vision-items`).send({ fileId: file.id }).expect(201)).body as VisionItem,
      ];
      expect(item!.image.url).toBe(file.url);
    });

    it('discards slots that were not confirmed within an hour', async () => {
      const stale = await slotFor(agent, JPEG, 'image/jpeg');
      await send(stale, JPEG).expect(204);
      const fresh = await slotFor(agent, JPEG, 'image/jpeg');

      const owner = new Client({ connectionString: process.env.TEST_DATABASE_OWNER_URL });
      await owner.connect();
      try {
        await owner.query('BEGIN');
        await owner.query(`SELECT set_config('app.user_id', $1, true)`, [alice.me.id]);
        await owner.query(`UPDATE files SET created_at = now() - interval '61 minutes' WHERE id = $1`, [
          stale.fileId,
        ]);
        await owner.query('COMMIT');
      } finally {
        await owner.end();
      }

      // Asking for the next slot is what sweeps the user's dead ones.
      await slotFor(agent, JPEG, 'image/jpeg');
      await agent.post(`${API}/files/${stale.fileId}/confirm`).expect(404);
      expect((await agent.post(`${API}/files/${fresh.fileId}/confirm`).expect(409)).body.code).toBe(
        'file_not_uploaded',
      );
      const storage = test.app.get(StoragePort);
      expect(await storage.stat(`u/${alice.me.id}/${stale.fileId}`)).toBeNull();
    });

    it('limits how many unconfirmed slots a user holds', async () => {
      for (let index = 0; index < 12; index += 1) await slotFor(agent, JPEG, 'image/jpeg');
      const refused = await agent
        .post(`${API}/files/upload-slots`)
        .send({ contentType: 'image/jpeg', sizeBytes: JPEG.length })
        .expect(409);
      expect(refused.body.code).toBe('upload_slots_exhausted');
    });
  });

  describe('vision items', () => {
    it('adds, lists, captions, reorders and deletes', async () => {
      expect(await board(agent)).toEqual([]);
      const first = await addItem(agent, { caption: '  The house by the sea  ' });
      const second = await addItem(agent);
      const third = await addItem(agent, { caption: 'Graduation day' });
      expect(first).toMatchObject({ caption: 'The house by the sea', goalId: null, position: 0 });
      expect(second).toMatchObject({ caption: '', position: 1 });
      expect((await board(agent)).map((item) => item.id)).toEqual([first.id, second.id, third.id]);

      const patched = (
        await agent
          .patch(`${API}/vision-items/${second.id}`)
          .send({ caption: 'Mornings in the mountains' })
          .expect(200)
      ).body as VisionItem;
      expect(patched).toMatchObject({ id: second.id, caption: 'Mornings in the mountains', position: 1 });

      const reordered = (
        await agent
          .put(`${API}/vision-items/order`)
          .send({ ids: [third.id, first.id, second.id] })
          .expect(200)
      ).body as VisionItem[];
      expect(reordered.map((item) => [item.id, item.position])).toEqual([
        [third.id, 0],
        [first.id, 1],
        [second.id, 2],
      ]);

      await agent.delete(`${API}/vision-items/${first.id}`).expect(204);
      expect((await board(agent)).map((item) => item.id)).toEqual([third.id, second.id]);
      // The object went with the item.
      await read(first.image.url).expect(404);
      await agent.delete(`${API}/vision-items/${first.id}`).expect(404);
      await agent.post(`${API}/files/${first.image.id}/confirm`).expect(404);
    });

    it('links an image to a goal of the user, and unlinks it', async () => {
      const demo = await startDemo(test);
      const goals = await asRuntimeRole(
        demo.me.id,
        async (client) =>
          (await client.query('SELECT id FROM goals ORDER BY position')).rows as Array<{ id: string }>,
      );
      const goalId = goals[0]!.id;
      const item = await addItem(demo.agent, { goalId, caption: 'Race day' });
      expect(item.goalId).toBe(goalId);
      const ofGoal = await board(demo.agent, `?goalId=${goalId}`);
      expect(ofGoal.map((entry) => entry.id)).toContain(item.id);
      expect(ofGoal.every((entry) => entry.goalId === goalId)).toBe(true);

      const unlinked = (
        await demo.agent.patch(`${API}/vision-items/${item.id}`).send({ goalId: null }).expect(200)
      ).body as VisionItem;
      expect(unlinked).toMatchObject({ goalId: null, caption: 'Race day' });

      // Somebody else's goal is not a goal: the composite foreign key refuses it.
      const foreign = await agent
        .post(`${API}/vision-items`)
        .send({ fileId: (await upload(agent)).id, goalId })
        .expect(422);
      expect(foreign.body).toMatchObject({ code: 'validation_failed', fields: { goalId: ['notFound'] } });
    });

    it('validates what it is given', async () => {
      const file = await upload(agent);
      const post = (body: Record<string, unknown>) => agent.post(`${API}/vision-items`).send(body);
      await post({}).expect(422);
      await post({ fileId: 'nope' }).expect(422);
      expect((await post({ fileId: file.id, caption: 'x'.repeat(201) }).expect(422)).body.fields).toEqual({
        caption: ['maxLength'],
      });

      // A slot that was never confirmed is not a file yet.
      const pending = await slotFor(agent, JPEG, 'image/jpeg');
      expect((await post({ fileId: pending.fileId }).expect(422)).body.fields).toEqual({
        fileId: ['notFound'],
      });

      const item = (await post({ fileId: file.id }).expect(201)).body as VisionItem;
      expect((await post({ fileId: file.id }).expect(409)).body.code).toBe('file_in_use');

      const other = await addItem(agent);
      for (const ids of [
        [item.id],
        [item.id, item.id],
        [item.id, other.id, '0190a1b2-0000-7000-8000-000000000001'],
      ]) {
        await agent.put(`${API}/vision-items/order`).send({ ids }).expect(422);
      }
      await agent.patch(`${API}/vision-items/not-a-uuid`).send({ caption: 'x' }).expect(404);
      await browser(test.app).get(`${API}/vision-items`).expect(401);
    });
  });

  describe('isolation', () => {
    it('keeps files and items of one user away from another', async () => {
      const bob = await signUp(test);
      const pending = await slotFor(agent, JPEG, 'image/jpeg');
      await send(pending, JPEG).expect(204);
      const item = await addItem(agent, { caption: 'Mine' });

      await bob.agent.post(`${API}/files/${pending.fileId}/confirm`).expect(404);
      const stolen = await bob.agent.post(`${API}/vision-items`).send({ fileId: item.image.id }).expect(422);
      expect(stolen.body.fields).toEqual({ fileId: ['notFound'] });
      await bob.agent.patch(`${API}/vision-items/${item.id}`).send({ caption: 'Bob was here' }).expect(404);
      await bob.agent.delete(`${API}/vision-items/${item.id}`).expect(404);
      await bob.agent
        .put(`${API}/vision-items/order`)
        .send({ ids: [item.id] })
        .expect(422);
      expect(await board(bob.agent)).toEqual([]);

      expect(await board(agent)).toMatchObject([{ id: item.id, caption: 'Mine' }]);
      const seen = await asRuntimeRole(bob.me.id, async (client) => ({
        files: (await client.query('SELECT count(*)::int AS n FROM files')).rows[0].n as number,
        items: (await client.query('SELECT count(*)::int AS n FROM vision_items')).rows[0].n as number,
      }));
      expect(seen).toEqual({ files: 0, items: 0 });
    });
  });

  describe('demo and clean-up', () => {
    it('gives the demo account a board of nine pictures, four of them for its goals', async () => {
      const demo = await startDemo(test, 'pt-BR');
      const items = await board(demo.agent);
      expect(items).toHaveLength(9);
      expect(items.map((item) => item.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
      expect(items.filter((item) => item.goalId).length).toBe(4);
      expect(items[0]!.caption).toBe('Cruzar a linha de chegada dos meus primeiros 10 km');
      for (const item of items) {
        expect(item.image).toMatchObject({ contentType: 'image/jpeg' });
        expect(item.image.width).toBeGreaterThanOrEqual(720);
        expect(item.image.sizeBytes).toBeLessThan(90 * 1024);
      }
      const served = await read(items[0]!.image.url).expect(200);
      expect((served.body as Buffer).length).toBe(items[0]!.image.sizeBytes);

      // A demo picture is an ordinary item: it can be removed like any other.
      await demo.agent.delete(`${API}/vision-items/${items[8]!.id}`).expect(204);
      expect(await board(demo.agent)).toHaveLength(8);
    });

    it('sweeps the objects of accounts that no longer exist, and only those', async () => {
      const storage = test.app.get(StoragePort);
      const sweeper = test.app.get(StorageSweepService);
      const leaving = await startDemo(test);
      await addItem(agent);
      expect(await storage.listFolders('u/')).toEqual(expect.arrayContaining([leaving.me.id, alice.me.id]));

      await leaving.agent.delete(`${API}/me`).expect(204);
      const result = await sweeper.sweep();
      expect(result.folders).toBeGreaterThanOrEqual(1);
      expect(result.objects).toBeGreaterThanOrEqual(9);
      const folders = await storage.listFolders('u/');
      expect(folders).not.toContain(leaving.me.id);
      expect(folders).toContain(alice.me.id);
      expect(await board(agent)).toHaveLength(1);
    });
  });
});
