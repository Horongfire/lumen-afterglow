# Lumen, Night Bloom

Concept demo by Perigee Studio (https://perigee-one.vercel.app). Fictional artist, arena and prices.

Opens on an aerial photo of a full stadium. Hover and click a section on the photo, drop into the 3D seats, sit down and see a photo of the stage from that angle, then book.

The photos in `assets/` were generated from renders of this page's own 3D model (same cameras), which is why the sections line up.

The stadium turns all the way round in photographs (`orbit.js`): four aerials (54, 0, 115 and 180 degrees; the first and third also mirrored) are projected back onto a simple model, each pixel taking the photo shot nearest to the current view that really saw that spot. To add an angle: render the page from a new camera, have the render finished into a photo without moving anything, add it to `PHOTOS` in `site.js`. If the bowl or the cameras change, the aerials have to be made again.
The engine in `venue/` is shared with the other Perigee ticketing demos.
This repo's `venue/engine.js` adds small things the shared kit does not have yet: the hooks `freeTint`, `onMode`, `covered` and `flying`, shadows drawn only when needed, and `pace()`, which lowers the resolution on slow machines. Keep them when syncing the kit.
