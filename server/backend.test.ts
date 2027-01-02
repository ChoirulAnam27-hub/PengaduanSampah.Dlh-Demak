import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  createWithdrawalSchema,
  depositSchema,
  patchDepositStatusSchema,
  patchDriverStatusSchema,
  patchFacilitySchema,
  patchUserStatusSchema,
  patchWithdrawalStatusSchema,
  transportSchema,
  wasteTypeSchema,
} from './schemas.js';

describe('SIMPAH Backend Zod Validation Schemas', () => {
  it('menolak status setoran tidak valid pada PATCH /api/deposits/:id/status', () => {
    assert.equal(patchDepositStatusSchema.safeParse({ status: 'StatusNgawur' }).success, false);
    assert.equal(patchDepositStatusSchema.safeParse({ status: 'Selesai' }).success, true);
    assert.equal(patchDepositStatusSchema.safeParse({ status: 'Ditolak' }).success, false);
    assert.equal(
      patchDepositStatusSchema.safeParse({ status: 'Ditolak', rejection_reason: 'Sampah tidak sesuai' }).success,
      true
    );
  });

  it('menolak volume negatif atau persentase > 100 pada PATCH /api/facilities/:id', () => {
    assert.equal(patchFacilitySchema.safeParse({ current_load_ton: -5 }).success, false);
    assert.equal(patchFacilitySchema.safeParse({ recycled_percentage: 120 }).success, false);
    assert.equal(
      patchFacilitySchema.safeParse({ current_load_ton: 42.5, recycled_percentage: 75 }).success,
      true
    );
  });

  it('memvalidasi status driver, akun user, dan penarikan saldo secara ketat', () => {
    assert.equal(patchDriverStatusSchema.safeParse({ status: 'LIBUR' }).success, false);
    assert.equal(patchDriverStatusSchema.safeParse({ status: 'NONAKTIF' }).success, true);
    assert.equal(patchUserStatusSchema.safeParse({ status: 'SUSPENDED' }).success, false);
    assert.equal(patchUserStatusSchema.safeParse({ status: 'AKTIF' }).success, true);
    assert.equal(patchWithdrawalStatusSchema.safeParse({ status: 'Pending' }).success, false);
    assert.equal(patchWithdrawalStatusSchema.safeParse({ status: 'Disetujui' }).success, true);
  });

  it('memvalidasi nominal minimal penarikan saldo Rp 1.000 & bilangan bulat', () => {
    assert.equal(
      createWithdrawalSchema.safeParse({ facility_id: 2, amount_idr: 500, method: 'TUNAI' }).success,
      false
    );
    assert.equal(
      createWithdrawalSchema.safeParse({ facility_id: 2, amount_idr: 15000.5, method: 'TUNAI' }).success,
      false
    );
    assert.equal(
      createWithdrawalSchema.safeParse({
        facility_id: 2,
        amount_idr: 25000,
        method: 'TRANSFER',
        account_info: 'BRI 0123456',
      }).success,
      true
    );
  });

  it('memvalidasi data pengangkutan, foto bukti base64 image, setoran, dan jenis sampah', () => {
    assert.equal(
      transportSchema.safeParse({
        waste_type_id: 1,
        weight_kg: 1200,
        origin_location: 'Pasar Bintoro',
        destination: 'TPA Candisari Mranggen',
        proof_image: 'javascript:alert(1)',
      }).success,
      false
    );
    assert.equal(
      transportSchema.safeParse({
        waste_type_id: 1,
        weight_kg: 1200,
        origin_location: 'Pasar Bintoro',
        destination: 'TPA Candisari Mranggen',
        proof_image: 'data:image/png;base64,iVBORw0KGgo=',
      }).success,
      true
    );
    assert.equal(
      depositSchema.safeParse({ facility_id: 2, waste_category: 'Organik', weight_kg: 0 }).success,
      false
    );
    assert.equal(
      depositSchema.safeParse({
        facility_id: 2,
        waste_category: 'Plastik',
        weight_kg: 2.5,
      }).success,
      false
    );
    assert.equal(
      depositSchema.safeParse({
        facility_id: 2,
        waste_category: 'Plastik',
        weight_kg: 2.5,
        proof_image: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      }).success,
      true
    );
    assert.equal(
      wasteTypeSchema.safeParse({
        code: 'kertas baru!',
        name: 'Kertas',
        label: 'Kertas Bekas',
        color_hex: '#10B981',
        price_per_kg: 1200,
      }).success,
      false
    );
  });
});

describe('SIMPAH Express API Security & Routing Guards', () => {
  it('merespons /api/health, menolak akses tanpa token (401), dan memblokir endpoint tidak dikenal (404)', async () => {
    process.env.NODE_ENV = 'test';
    const { app } = await import('./index.js');
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      const healthBody = (await healthRes.json()) as { ok?: boolean };
      assert.equal(healthBody.ok, true);

      const bootstrapRes = await fetch(`${baseUrl}/api/bootstrap`);
      assert.equal(bootstrapRes.status, 401);

      const withdrawRes = await fetch(`${baseUrl}/api/withdrawals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility_id: 2, amount_idr: 10000, method: 'TUNAI' }),
      });
      assert.equal(withdrawRes.status, 401);

      const unknownRes = await fetch(`${baseUrl}/api/endpoint-yang-tidak-ada`);
      assert.equal(unknownRes.status, 404);

      const forgedRes = await fetch(`${baseUrl}/api/bootstrap`, {
        headers: { Authorization: 'Bearer token.palsu.invalid' },
      });
      assert.equal(forgedRes.status, 401);

      const badOriginRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://evil-site.example' },
      });
      assert.equal(badOriginRes.status, 403);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
