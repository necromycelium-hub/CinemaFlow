import { NextRequest, NextResponse } from "next/server";
import { officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";

const GRAPHQL_URL = "https://rd.caribbeancinemas.com/graphql";
const SCHEMA_PROBE = `
  query CinemaFlowSeatProtocolProbe {
    __schema {
      queryType {
        fields {
          name
          args { name type { kind name ofType { kind name ofType { kind name } } } }
        }
      }
      mutationType {
        name
        fields {
          name
          args { name type { kind name ofType { kind name ofType { kind name } } } }
          type { kind name ofType { kind name } }
        }
      }
    }
  }
`;

type GraphQLTypeRef = { kind?: string; name?: string | null; ofType?: GraphQLTypeRef | null };
type SchemaField = { name: string; args?: { name: string; type: GraphQLTypeRef }[]; type?: GraphQLTypeRef };
type SchemaPayload = {
  data?: {
    __schema?: {
      queryType?: { fields: SchemaField[] };
      mutationType?: { name: string; fields: SchemaField[] } | null;
    };
  };
  errors?: { message?: string }[];
};

const unwrap = (type: GraphQLTypeRef | null | undefined): string => {
  if (!type) return "unknown";
  if (type.name) return type.name;
  return (type.kind ?? "unknown") + (type.ofType ? "<" + unwrap(type.ofType) + ">" : "");
};

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("bookingUrl");
  if (!raw) return NextResponse.json({ error: "bookingUrl is required" }, { status: 400 });
  const safe = officialBookingUrl(raw);
  if (!safe) return NextResponse.json({ error: "Only official Caribbean Cinemas URLs are accepted." }, { status: 400 });
  const url = new URL(safe);
  if (url.hostname !== "rd.caribbeancinemas.com") {
    return NextResponse.json({ error: "Only the Dominican Republic site is supported." }, { status: 400 });
  }
  const match = url.pathname.match(/^\/([^/]+)\/checkout\/showing\/[^/]+\/(\d+)\/?$/);
  if (!match) return NextResponse.json({ error: "A valid Dominican showing URL is required." }, { status: 400 });
  const seatMapUrl = `https://rd.caribbeancinemas.com/${match[1]}/checkout/seats/${match[2]}/`;

  try {
    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Origin: "https://rd.caribbeancinemas.com",
        Referer: seatMapUrl,
        "User-Agent": "CinemaFlow/1.0 (+https://cinemaflow-senlie.vercel.app)",
      },
      body: JSON.stringify({ query: SCHEMA_PROBE, variables: {} }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    const payload = await response.json() as SchemaPayload;
    if (!response.ok || payload.errors?.length || !payload.data?.__schema) {
      return NextResponse.json({
        provider: "caribbean-rd-graphql-introspection",
        status: "introspection_unavailable",
        httpStatus: response.status,
        errors: payload.errors?.map(error => error.message || "GraphQL error") ?? [],
        note: "The official service did not expose schema introspection. No selection or checkout mutation was attempted.",
      }, { status: 200, headers: { "Cache-Control": "no-store" } });
    }

    const schema = payload.data.__schema;
    const relevant = (field: { name: string }) => /seat|order|ticket|reservation|booking|cart|checkout|payment|showing/i.test(field.name);
    const queryFields = (schema.queryType?.fields ?? []).filter(relevant).map(field => ({
      name: field.name,
      args: (field.args ?? []).map(arg => ({ name: arg.name, type: unwrap(arg.type) })),
    }));
    const mutations = (schema.mutationType?.fields ?? []).map(field => ({
      name: field.name,
      args: (field.args ?? []).map(arg => ({ name: arg.name, type: unwrap(arg.type) })),
      returns: unwrap(field.type),
    }));
    const relevantMutations = mutations.filter(relevant);
    return NextResponse.json({
      provider: "caribbean-rd-graphql-introspection",
      status: "schema_available",
      showingId: match[2],
      queryFields,
      mutationType: schema.mutationType?.name ?? null,
      relevantMutations,
      mutationCount: mutations.length,
      note: relevantMutations.length
        ? "Mutation names and argument types are discovery evidence only. No mutation was executed and no seat was held."
        : "No seat/order/checkout-related mutation was exposed by the public schema. No mutation was executed.",
      inspectedAt: new Date().toISOString(),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      provider: "caribbean-rd-graphql-introspection",
      status: "source_unreachable",
      reason: error instanceof Error ? error.message : "Could not inspect the public GraphQL schema.",
      note: "No selection or checkout mutation was attempted.",
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
