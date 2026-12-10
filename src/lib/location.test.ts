import assert from "node:assert/strict";
import { test } from "node:test";
import { LOCATION_OFF, LOCATION_SLOW, geolocationMessage, readDevicePosition } from "./location";

function fakeGeo(steps: Array<"ok" | number>): { geo: Geolocation; options: PositionOptions[] } {
  const options: PositionOptions[] = [];
  let index = 0;
  const geo: Geolocation = {
    getCurrentPosition(success, error, next) {
      options.push(next ?? {});
      const step = steps[index++] ?? 2;
      if (step === "ok") {
        success({ coords: { latitude: 34.092, longitude: -117.435, accuracy: 40 } } as GeolocationPosition);
        return;
      }
      error?.({ code: step } as GeolocationPositionError);
    },
    watchPosition() {
      return 0;
    },
    clearWatch() {},
  };
  return { geo, options };
}

test("a high-accuracy timeout retries with a cached coarse position", async () => {
  const { geo, options } = fakeGeo([3, "ok"]);
  const position = await readDevicePosition(geo);
  assert.equal(position.coords.latitude, 34.092);
  assert.equal(options.length, 2);
  assert.equal(options[0]?.enableHighAccuracy, true);
  assert.equal(options[1]?.enableHighAccuracy, false);
  assert.equal(options[1]?.maximumAge, 5 * 60 * 1000);
});

test("a denied location prompt is not retried and is not called a lookup failure", async () => {
  const { geo, options } = fakeGeo([1]);
  await assert.rejects(readDevicePosition(geo), (error: unknown) => geolocationMessage(error) === LOCATION_OFF);
  assert.equal(options.length, 1);
  assert.equal(geolocationMessage({ code: 3 }), LOCATION_SLOW);
});
