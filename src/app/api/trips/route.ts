import { requireDriver } from "@/lib/auth";
import { createTrip, getDriverAuth, getTrip, getTruck } from "@/lib/data";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { driverView } from "@/lib/driver-view";
import { recordAudit } from "@/lib/office";
import { asRecord, parseDate, parseOdometer, parsePhoto } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const session = await requireDriver(request);
    if (session instanceof Response) return session;
    const body = asRecord(await readBody(request));
    const truckId = typeof body.truckId === "string" ? body.truckId : "";
    if (!isUuid(truckId)) throw new HttpError(400, "Pick a truck.");
    const truck = await getTruck(truckId);
    if (!truck?.active) {
      return json({ error: "Pick a truck that is on the road." }, 400);
    }
    const driver = await getDriverAuth(session.driverId);
    if (!driver?.active) return json({ error: "Sign in again." }, 401);
    const startDate = parseDate(body.startDate, "the start date");
    const startOdometer = parseOdometer(body.startOdometer, "the starting miles");
    const startPhoto = parsePhoto(body.startPhoto, "The starting odometer photo", false);
    const id = await createTrip({
      driverId: session.driverId,
      truckId,
      startDate,
      startOdometer,
      payRate: driver.payRate,
      startPhoto,
    });
    await recordAudit(id, { role: "driver", label: session.driverName }, "Started the trip.");
    const trip = await getTrip(id);
    if (!trip) return json({ error: "The trip did not save. Try again." }, 500);
    return json({ trip: driverView(trip) });
  } catch (error) {
    return handle(error);
  }
}
