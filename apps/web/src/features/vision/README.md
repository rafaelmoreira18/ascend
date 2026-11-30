# vision

The vision board (`/vision`, inside the shell): the user's pictures in a two-column masonry, played by
the morning session in the same order.

- **Add** from the camera or the library. The file is resized on the device to 1600 px on its longest
  side and re-encoded as JPEG before anything is sent (`prepare.ts`), which also drops metadata such as
  the GPS position. Then: upload slot -> PUT to the store -> confirm -> board item (`api.ts`).
- **Caption** and **goal** in the add and edit sheets; **delete** asks once.
- **Arrange** mode moves an image earlier or later (optimistic, `PUT /vision-items/order`).
- **Viewer**: full screen, swipe or arrow keys, swipe down or Escape to close.

## For other features

```tsx
import { GoalVision } from '@/features/vision/GoalVision';   // strip of a goal's images + add, for the goal page
import { VisionLink } from '@/features/vision/VisionLink';   // one row that opens the board
```

`GoalVision` reads the same cached list as the board (`visionQuery`), so nothing is fetched twice.

## Files

`layout.ts` (pure, tested: `fitWithin`, `distribute` for the masonry, `move`), `prepare.ts`, `api.ts`,
`components/` (`VisionGrid`, `Viewer`, `AddImageSheet`, `EditImageSheet`, `GoalPicker`).

## Decisions

- Masonry is computed (`distribute`: next item to the shortest column) instead of CSS columns, so the
  reading order stays close to the board order.
- Text over a photo (captions on tiles, the viewer) sets `color-scheme: dark` locally: tokens only,
  readable in both themes.
- Image URLs are short-lived but stable for half an hour, so the list is cached for ten minutes.
- The feature registry has no hook for a link inside another tab, so the entry points are placed by
  the screens themselves: `VisionLink` at the end of Today and of Goals, `GoalVision` on the goal page.
