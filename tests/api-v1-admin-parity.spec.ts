import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("API v1 Admin & Website Parity T4 tests");

function strongPassword(): string {
  return `Par1!${randomBytes(12).toString("base64url")}aA1`;
}

test.describe("T4: /api/v1 Admin & Website Parity + Role Matrix", () => {
  test.describe.configure({ timeout: 240_000 });

  const userIds: string[] = [];
  const rateLimitKeys: string[] = [];
  const branchIds: string[] = [];
  const photoIds: string[] = [];
  const albumIds: string[] = [];
  const carouselIds: string[] = [];
  const eventIds: string[] = [];
  const convCleanupUserIds: string[] = [];

  test.afterAll(async () => {
    test.setTimeout(120_000);
    await Promise.all([
      carouselIds.length > 0
        ? prisma.carouselPost
            .deleteMany({ where: { id: { in: carouselIds } } })
            .catch(() => {})
        : Promise.resolve(),
      albumIds.length > 0
        ? prisma.album
            .deleteMany({ where: { id: { in: albumIds } } })
            .catch(() => {})
        : Promise.resolve(),
      photoIds.length > 0
        ? prisma.galleryPhoto
            .deleteMany({ where: { id: { in: photoIds } } })
            .catch(() => {})
        : Promise.resolve(),
      branchIds.length > 0
        ? prisma.branch
            .deleteMany({ where: { id: { in: branchIds } } })
            .catch(() => {})
        : Promise.resolve(),
      eventIds.length > 0
        ? prisma.event
            .deleteMany({ where: { id: { in: eventIds } } })
            .catch(() => {})
        : Promise.resolve(),
      rateLimitKeys.length > 0
        ? prisma.rateLimit
            .deleteMany({ where: { key: { in: rateLimitKeys } } })
            .catch(() => {})
        : Promise.resolve(),
      convCleanupUserIds.length > 0
        ? prisma.friendship
            .deleteMany({
              where: {
                OR: [
                  { requesterId: { in: convCleanupUserIds } },
                  { addresseeId: { in: convCleanupUserIds } },
                ],
              },
            })
            .catch(() => {})
        : Promise.resolve(),
      userIds.length > 0
        ? prisma.user
            .deleteMany({ where: { id: { in: userIds } } })
            .catch(() => {})
        : Promise.resolve(),
    ]);
  });

  async function createRoleUser(role: "USER" | "MODERATOR" | "ADMIN") {
    const suffix = randomBytes(5).toString("hex");
    const email = `parity.${role.toLowerCase()}.${suffix}@example.test`;
    const password = strongPassword();
    const user = await prisma.user.create({
      data: {
        name: `Parity ${role} ${suffix}`,
        email,
        role,
        passwordHash: await bcrypt.hash(password, 4),
        emailVerified: new Date(),
        onboardingCompletedAt: new Date(),
        chatTermsAcceptedAt: new Date(),
        termsAcceptedAt: new Date(),
        termsVersion: "2026-04",
      },
      select: { id: true, email: true, role: true },
    });
    userIds.push(user.id);
    rateLimitKeys.push(`auth_login:${email}`, `translate:${user.id}`);
    return { ...user, password };
  }

  test("covers public geo/themes, notification respond, event toggle, bookings CSV export, branches, gallery, carousel, and logs with strict RBAC", async ({
    request,
  }) => {
    await prisma.systemSetting.upsert({
      where: { key: "chatEnabled" },
      update: { value: "true" },
      create: { key: "chatEnabled", value: "true" },
    });

    const [regular, moderator, admin, requester] = await Promise.all([
      createRoleUser("USER"),
      createRoleUser("MODERATOR"),
      createRoleUser("ADMIN"),
      createRoleUser("USER"),
    ]);
    convCleanupUserIds.push(regular.id, requester.id);

    const [loginUser, loginMod, loginAdmin] = await Promise.all([
      (
        await request.post("/api/v1/auth/login", {
          data: { email: regular.email, password: regular.password },
        })
      ).json(),
      (
        await request.post("/api/v1/auth/login", {
          data: { email: moderator.email, password: moderator.password },
        })
      ).json(),
      (
        await request.post("/api/v1/auth/login", {
          data: { email: admin.email, password: admin.password },
        })
      ).json(),
    ]);

    const hUser = { Authorization: `Bearer ${loginUser.accessToken}` };
    const hMod = { Authorization: `Bearer ${loginMod.accessToken}` };
    const hAdmin = { Authorization: `Bearer ${loginAdmin.accessToken}` };

    // 1. Public geo + themes
    const geoRes = await request.get("/api/v1/geo/morocco");
    expect(geoRes.status()).toBe(200);
    const geoBody = await geoRes.json();
    expect(geoBody.regions.length).toBeGreaterThanOrEqual(12);
    expect(geoBody.cities.length).toBeGreaterThan(20);

    const themesRes = await request.get("/api/v1/themes");
    expect(themesRes.status()).toBe(200);
    const themesBody = await themesRes.json();
    expect(Array.isArray(themesBody.themes)).toBe(true);
    expect(themesBody.themes.length).toBeGreaterThan(0);

    // 2. Notification respond (accept friend request)
    const pairKey = [regular.id, requester.id].sort().join(":");
    await prisma.friendship.create({
      data: {
        pairKey,
        requesterId: requester.id,
        addresseeId: regular.id,
        status: "PENDING",
      },
    });
    const frNotif = await prisma.notification.create({
      data: {
        userId: regular.id,
        type: "FRIEND_REQUEST_RECEIVED",
        i18nKey: "notifications.friendRequestReceived",
        params: { actorName: "Requester" },
        data: { actorId: requester.id, requestState: "PENDING" },
      },
    });
    const respondRes = await request.post(
      `/api/v1/notifications/${frNotif.id}/respond`,
      {
        headers: hUser,
        data: { decision: "accept" },
      },
    );
    expect(respondRes.status()).toBe(200);
    const respondBody = await respondRes.json();
    expect(respondBody.state).toBe("ACCEPTED");

    // 3. Event toggle + Bookings CSV export (formula-safe, ADMIN only)
    const ev = await prisma.event.create({
      data: {
        slug: `parity-ev-${randomBytes(4).toString("hex")}`,
        titleAr: "لقاء اختبار",
        titleEn: "Parity Event",
        descriptionAr: "وصف",
        descriptionEn: "Desc",
        date: new Date(Date.now() + 7 * 86_400_000),
        time: "18:00",
        location: "Rabat",
        posterUrl: "/patterns/girih.svg",
        isNew: false,
        bookingOpen: true,
        capacityType: "OPEN",
      },
    });
    eventIds.push(ev.id);

    await prisma.booking.create({
      data: {
        eventId: ev.id,
        userId: regular.id,
        fullName: "=CMD('calc')",
        email: regular.email!,
        city: "Rabat",
        age: 21,
        motive: "+1+1",
        status: "CONFIRMED",
        confirmed: true,
      },
    });

    expect(
      (
        await request.post(`/api/v1/events/${ev.id}/toggle`, {
          headers: hUser,
          data: { field: "isNew", value: true },
        })
      ).status(),
    ).toBe(403);
    const modToggleRes = await request.post(`/api/v1/events/${ev.id}/toggle`, {
      headers: hMod,
      data: { field: "isNew", value: true },
    });
    expect(modToggleRes.status()).toBe(200);
    expect((await modToggleRes.json()).event.isNew).toBe(true);

    expect(
      (
        await request.get(`/api/v1/admin/bookings/export?eventId=${ev.id}`, {
          headers: hUser,
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.get(`/api/v1/admin/bookings/export?eventId=${ev.id}`, {
          headers: hMod,
        })
      ).status(),
    ).toBe(403);
    const exportRes = await request.get(
      `/api/v1/admin/bookings/export?eventId=${ev.id}`,
      { headers: hAdmin },
    );
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()["content-type"]).toContain("text/csv");
    const csvText = await exportRes.text();
    expect(csvText).toContain('"\'=CMD(\'calc\')"');
    expect(csvText).toContain('"\'+1+1"');

    // 4. Branches + suggest-region
    expect(
      (await request.get("/api/v1/admin/branches", { headers: hUser })).status(),
    ).toBe(403);
    const suggestRes = await request.post(
      "/api/v1/admin/branches/suggest-region",
      {
        headers: hMod,
        data: { latitude: 33.9716, longitude: -6.8498 },
      },
    );
    expect(suggestRes.status()).toBe(200);
    const suggestBody = await suggestRes.json();
    expect(suggestBody.regionId).toBeTruthy();

    const idemKey = randomUUID();
    const branchPayload = {
      idempotencyKey: idemKey,
      kind: "CUSTOM",
      nameAr: `فرع تجربة ${randomBytes(3).toString("hex")}`,
      nameEn: `Parity Branch ${randomBytes(3).toString("hex")}`,
      regionId: suggestBody.regionId,
      latitude: 23.714 + Math.random() * 0.01,
      longitude: -15.936 + Math.random() * 0.01,
      active: true,
      sortOrder: 99,
    };
    const createBranchRes = await request.post("/api/v1/admin/branches", {
      headers: hMod,
      data: branchPayload,
    });
    expect(createBranchRes.status()).toBe(201);
    const branch = (await createBranchRes.json()).branch;
    branchIds.push(branch.id);

    // Idempotency replay returns 200 with same branch
    const replayBranchRes = await request.post("/api/v1/admin/branches", {
      headers: hMod,
      data: branchPayload,
    });
    expect(replayBranchRes.status()).toBe(200);
    expect((await replayBranchRes.json()).branch.id).toBe(branch.id);

    const patchBranchRes = await request.patch(
      `/api/v1/admin/branches/${branch.id}`,
      { headers: hMod, data: { active: false } },
    );
    expect(patchBranchRes.status()).toBe(200);
    expect((await patchBranchRes.json()).branch.active).toBe(false);

    const delBranchRes = await request.delete(
      `/api/v1/admin/branches/${branch.id}`,
      { headers: hAdmin },
    );
    expect(delBranchRes.status()).toBe(200);

    // 5. Gallery Photos (MOD can GET/POST, only ADMIN can PATCH/DELETE) + Albums
    expect(
      (
        await request.get("/api/v1/admin/gallery/photos", { headers: hUser })
      ).status(),
    ).toBe(403);
    const modCreatePhotoRes = await request.post(
      "/api/v1/admin/gallery/photos",
      {
        headers: hMod,
        data: {
          captionAr: "صورة تجربة",
          captionEn: "Parity Photo",
          imageUrl: "/patterns/girih.svg",
        },
      },
    );
    expect(modCreatePhotoRes.status()).toBe(201);
    const photo = (await modCreatePhotoRes.json()).photo;
    photoIds.push(photo.id);

    // Moderator forbidden on PATCH/DELETE photo
    expect(
      (
        await request.patch(`/api/v1/admin/gallery/photos/${photo.id}`, {
          headers: hMod,
          data: { captionEn: "Blocked" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.delete(`/api/v1/admin/gallery/photos/${photo.id}`, {
          headers: hMod,
        })
      ).status(),
    ).toBe(403);

    // Admin can PATCH photo
    const adminPatchPhotoRes = await request.patch(
      `/api/v1/admin/gallery/photos/${photo.id}`,
      {
        headers: hAdmin,
        data: { captionEn: "Parity Photo Updated" },
      },
    );
    expect(adminPatchPhotoRes.status()).toBe(200);
    expect((await adminPatchPhotoRes.json()).photo.captionEn).toBe(
      "Parity Photo Updated",
    );

    // Albums CRUD (MOD allowed)
    const createAlbumRes = await request.post("/api/v1/admin/gallery/albums", {
      headers: hMod,
      data: {
        nameAr: "ألبوم تجربة",
        nameEn: "Parity Album",
        published: false,
        photoIds: [photo.id],
      },
    });
    expect(createAlbumRes.status()).toBe(201);
    const album = (await createAlbumRes.json()).album;
    albumIds.push(album.id);

    const setAlbumPhotosRes = await request.put(
      `/api/v1/admin/gallery/albums/${album.id}/photos`,
      { headers: hMod, data: { photoIds: [photo.id] } },
    );
    expect(setAlbumPhotosRes.status()).toBe(200);

    expect(
      (
        await request.delete(`/api/v1/admin/gallery/albums/${album.id}`, {
          headers: hMod,
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.delete(`/api/v1/admin/gallery/photos/${photo.id}`, {
          headers: hAdmin,
        })
      ).status(),
    ).toBe(200);

    // 6. Carousel CRUD + reorder
    const c1Res = await request.post("/api/v1/admin/carousel", {
      headers: hMod,
      data: { imageUrl: "/patterns/girih.svg", order: 1, active: true },
    });
    const c2Res = await request.post("/api/v1/admin/carousel", {
      headers: hMod,
      data: { imageUrl: "/patterns/girih.svg", order: 2, active: false },
    });
    expect(c1Res.status()).toBe(201);
    expect(c2Res.status()).toBe(201);
    const c1 = (await c1Res.json()).post;
    const c2 = (await c2Res.json()).post;
    carouselIds.push(c1.id, c2.id);

    const reorderRes = await request.post("/api/v1/admin/carousel/reorder", {
      headers: hMod,
      data: { ids: [c2.id, c1.id] },
    });
    expect(reorderRes.status()).toBe(200);
    const reorderedPosts = (await reorderRes.json()).posts as Array<{
      id: string;
      order: number;
    }>;
    expect(reorderedPosts.find((p) => p.id === c2.id)?.order).toBe(0);
    expect(reorderedPosts.find((p) => p.id === c1.id)?.order).toBe(1);

    expect(
      (
        await request.delete(`/api/v1/admin/carousel/${c1.id}`, {
          headers: hMod,
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.delete(`/api/v1/admin/carousel/${c2.id}`, {
          headers: hMod,
        })
      ).status(),
    ).toBe(200);

    // 7. Admin User GET + Audit Logs + User Activity (ADMIN only)
    expect(
      (
        await request.get(`/api/v1/admin/users/${regular.id}`, {
          headers: hMod,
        })
      ).status(),
    ).toBe(403);
    const adminUserRes = await request.get(
      `/api/v1/admin/users/${regular.id}`,
      { headers: hAdmin },
    );
    expect(adminUserRes.status()).toBe(200);
    const adminUserBody = await adminUserRes.json();
    expect(adminUserBody.user.id).toBe(regular.id);
    expect(JSON.stringify(adminUserBody)).not.toContain("passwordHash");

    expect(
      (await request.get("/api/v1/admin/logs", { headers: hMod })).status(),
    ).toBe(403);
    const logsRes = await request.get("/api/v1/admin/logs?limit=5", {
      headers: hAdmin,
    });
    expect(logsRes.status()).toBe(200);
    expect((await logsRes.json()).logs.length).toBeGreaterThan(0);

    const userActRes = await request.get(
      `/api/v1/admin/users/${moderator.id}/activity?limit=5`,
      { headers: hAdmin },
    );
    expect(userActRes.status()).toBe(200);
    expect((await userActRes.json()).logs.length).toBeGreaterThan(0);

    // 8. Admin translate (RBAC + validation)
    expect(
      (
        await request.post("/api/v1/admin/translate", {
          headers: hUser,
          data: { text: "مرحبا", from: "ar", to: "en" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post("/api/v1/admin/translate", {
          headers: hMod,
          data: { text: "hi", from: "en", to: "en" },
        })
      ).status(),
    ).toBe(400);
  });
});
