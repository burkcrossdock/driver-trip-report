import { requireAdmin } from "@/lib/auth";
import { getDriverAuth, getTruck, queryTrips } from "@/lib/data";
import { officeCreateTrip } from "@/lib/office";
import { tripQueryFromFields } from "@/lib/filters";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { settleClosedTrip } from "@/lib/pay";
import { normalizeTeam } from "@/lib/team";
import { asRecord, parseDate, parseOdometer, parsePhoto, parseRate } from "@/lib/validate";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const url = new URL(request.url);
    const trips = await queryTrips(tripQueryFromFields((name) => url.searchParams.get(name) ?? ""));
    return json({
      trips: trips.map((trip) => ({
        ...trip,
        settlement: settleClosedTrip(trip),
      })),
    });
  } catch (error) {
    return handle(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const body = asRecord(await readBody(request));
    const driverId = typeof body.driverId === "string" ? body.driverId : "";
    const truckId = typeof body.truckId === "string" ? body.truckId : "";
    if (!isUuid(driverId) || !isUuid(truckId)) throw new HttpError(400, "Pick a driver and a truck.");
    const driver = await getDriverAuth(driverId);
    const truck = await getTruck(truckId);
    if (!driver) throw new HttpError(400, "Pick a driver.");
    if (!truck) throw new HttpError(400, "Pick a truck.");
    const team = normalizeTeam({
      isTeam: body.isTeam === true,
      driverId,
      coDriverId: typeof body.coDriverId === "string" ? body.coDriverId : null,
      teamPayMode: typeof body.teamPayMode === "string" ? body.teamPayMode : null,
      teamPayRecipientId: typeof body.teamPayRecipientId === "string" ? body.teamPayRecipientId : null,
      requirePayChoice: false,
    });
    const id = await officeCreateTrip({ role: "admin", label: "Office" }, {
      driverId,
      truckId,
      startDate: parseDate(body.startDate, "the start date"),
      startOdometer: parseOdometer(body.startOdometer, "the starting miles"),
      payRate: body.payRate == null || body.payRate === "" ? driver.payRate : parseRate(body.payRate),
      startPhoto: parsePhoto(body.startPhoto, "The starting odometer photo", false),
      ...team,
    });
    return json({ id });
  } catch (error) {
    return handle(error);
  }
}
