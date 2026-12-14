import type { AuthenticationResponse } from "@/data/auth/api-types";
import { LIVE_FIXTURE_TOKEN, type LiveFixtureHandler } from "@/data/reference-preview/live-transport";
import { createNotificationFixtureHandler } from "./notifications";
import { createAccountFixtureHandler } from "./account";
import { createCompanyFixtureHandler } from "./company";
import { createBidsFixtureHandler } from "./bids";

function initialAuthentication(scenario: string): AuthenticationResponse | null {
  if (scenario.split("-").includes("guest")) return null;
  const hasCompany = scenario !== "unregistered" && scenario !== "bid-alerts-unregistered" && !scenario.startsWith("alarms-") && !scenario.startsWith("onboarding") && !scenario.startsWith("signup");
  return {
    accessToken: LIVE_FIXTURE_TOKEN, tokenType: "Bearer", expiresInSeconds: 3600,
    account: { id: 42, email: "mate@pinemes.com" },
    companyContext: hasCompany ? { companyId: 77, role: "ADMIN" } : null,
    companyOnboarding: hasCompany ? { status: "COMPLETED", availableActions: [] } : {
      status: "NOT_STARTED", availableActions: ["START_NOW", "FIND_COMPANY", "REGISTER_COMPANY"],
    },
  };
}

/** One in-memory server/session per scenario, retained while navigating within that scenario. */
export function createLiveFixtureRuntime(scenario: string) {
  let authentication = initialAuthentication(scenario);
  const company = createCompanyFixtureHandler(scenario, () => authentication?.account.id);
  const account = createAccountFixtureHandler(scenario, () =>
    Boolean(authentication?.companyContext && company.requiresManagerTransfer(authentication.account.id)));
  const handlers = [createNotificationFixtureHandler(scenario), account, company, createBidsFixtureHandler(scenario, () => authentication?.companyContext != null)];
  const handler: LiveFixtureHandler = async (url, init) => {
    for (const handle of handlers) {
      const response = await handle(url, init);
      if (!response) continue;
      const changesMembership = init.method === "POST" && [
        "/api/v1/unverified-company-registrations",
        "/api/v1/company-registrations",
        "/api/v1/company-membership-invitations/acceptance",
      ].includes(url.pathname);
      if (authentication && response.ok && changesMembership) {
        const body = await response.clone().json();
        if (body.isSuccess && typeof body.data?.companyId === "number" && typeof body.data?.role === "string") {
          authentication = {
            ...authentication,
            companyContext: { companyId: body.data.companyId, role: body.data.role },
            companyOnboarding: { status: "COMPLETED", availableActions: [] },
          };
        }
      }
      return response;
    }
    return null;
  };
  return {
    handler,
    dispose: company.dispose,
    readAuthentication: () => authentication,
    acceptAuthentication: (value: AuthenticationResponse) => {
      authentication = { ...value, accessToken: LIVE_FIXTURE_TOKEN };
      return authentication;
    },
    logout: () => { authentication = null; },
  };
}

const sessions = new Map<string, ReturnType<typeof createLiveFixtureRuntime>>();
export function getLiveFixtureRuntime(scenario: string) {
  let session = sessions.get(scenario);
  if (!session) { session = createLiveFixtureRuntime(scenario); sessions.set(scenario, session); }
  return session;
}
export function resetLiveFixtureRuntime(scenario: string) {
  sessions.get(scenario)?.dispose();
  sessions.delete(scenario);
}
