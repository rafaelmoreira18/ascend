# vision

Owns `files` and `vision_items`: uploads (images only) and the vision board.

## Routes

| Route                         | Notes                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| `POST /files/upload-slots`    | `{ contentType, sizeBytes }` -> `201 { fileId, upload: { url, method, headers }, expiresAt }` |
| `POST /files/{id}/confirm`    | Checks the object and answers `ImageFile { id, url, contentType, width, height, sizeBytes }` |
| `GET /vision-items?goalId=`   | `VisionItem[]` in board order, each with a short-lived image URL                         |
| `POST /vision-items`          | `{ fileId, caption?, goalId? }` -> `201 VisionItem`, appended at the end                 |
| `PATCH /vision-items/{id}`    | `{ caption?, goalId? }`; `goalId: null` unlinks                                          |
| `PUT /vision-items/order`     | `{ ids }`: every item exactly once, in the new order -> `VisionItem[]`                   |
| `DELETE /vision-items/{id}`   | `204`; deletes the item, its file row and the object                                     |

Error codes: `file_invalid` (422: not the declared image, wrong size, larger than 8192 px a side),
`file_not_uploaded` (409), `upload_slots_exhausted` (409, 12 unconfirmed slots), `file_in_use` (409),
`vision_board_full` (409, 60 images), `validation_failed` with `fields` (`fileId: ['notFound']`,
`goalId: ['notFound']`, `ids: ['mismatch']`).

## Upload flow

1. **Slot**: JPEG, PNG or WebP, at most 5 MB. A `pending` row is created and the store signs a PUT
   for exactly that type and size, good for ten minutes.
2. The browser sends the file straight to the store with the request the slot dictates.
3. **Confirm**: the object must exist and have the promised size; its first bytes decide what it is
   (`image-probe.ts`: signature and header of JPEG, PNG, WebP), never the name or the declared type;
   width and height are read from the header. Only then is the file `ready`. A rejected object is
   deleted at once. Confirming twice is harmless.

Images are returned with a read URL that lives between 30 and 60 minutes.

## Clean-up

- `pending` files older than one hour (rows and objects) are purged when their user asks for the next
  slot. Row level security hides them from everything but that user's own request, the same reason
  idempotency keys are cleaned that way.
- `StorageSweepService` runs hourly: objects live under `u/<userId>/`, and folders whose account no
  longer exists (expired guests, deleted accounts) are removed. It is the one statement of the module
  that reads `users` (ids only), because the database cascade cannot reach the store.

## Demo board

`demo/vision.step.ts` (order 450) gives a demo account nine images, four linked to the demo goals,
with captions in `en` and `pt-BR`. **No photograph is shipped.** The pictures are drawn by code
(`demo/demo-scenes.ts` describes each scene: sky gradient, sun or moon, ridges, water, stars, aurora
ribbons, in the hues of the life-area palette; `demo/demo-art.ts` renders them) and encoded by the
small baseline JPEG encoder in `jpeg-encoder.ts`. The output is committed in `demo/art/` (about 35 KB
each) because rendering takes over a second of CPU, too much for the request that creates a demo on a
quarter of a vCPU. To regenerate after changing a scene:

    cd apps/api && npx ts-node -T src/modules/vision/demo/render-art.ts

## Decisions

- One file backs at most one board item; deleting the item deletes the file (a goal that used it as
  its image is unlinked by the foreign key).
- A goal link is checked by the composite foreign key `(user_id, goal_id)`; the module never reads
  the goals tables.
- `FilesService` is exported (`describe(ids)`, `remove(id)`) so goals can show and replace their image.
- Demo objects are real objects in the new user's folder: the demo uses the same read path as an
  upload and is cleaned by the same sweep.
