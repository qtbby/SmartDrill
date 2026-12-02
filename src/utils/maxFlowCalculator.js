const EPSILON = 1e-9;

function nodeKey(value) {
  return String(value || "").trim().toLocaleLowerCase();
}

function addEdge(graph, from, to, capacity, metadata = null) {
  const forward = { to, capacity, residual: capacity, reverse: graph[to].length, metadata };
  const reverse = { to: from, capacity: 0, residual: 0, reverse: graph[from].length, metadata: null };
  graph[from].push(forward);
  graph[to].push(reverse);
  return forward;
}

function findAugmentingPath(graph, source, sink) {
  const parent = Array(graph.length).fill(null);
  const queue = [source];
  parent[source] = { node: source, edgeIndex: -1 };

  for (let cursor = 0; cursor < queue.length && parent[sink] === null; cursor += 1) {
    const node = queue[cursor];
    graph[node].forEach((edge, edgeIndex) => {
      if (edge.residual > EPSILON && parent[edge.to] === null) {
        parent[edge.to] = { node, edgeIndex };
        queue.push(edge.to);
      }
    });
  }

  if (parent[sink] === null) return null;

  let amount = Infinity;
  for (let node = sink; node !== source; node = parent[node].node) {
    const { node: previous, edgeIndex } = parent[node];
    amount = Math.min(amount, graph[previous][edgeIndex].residual);
  }
  for (let node = sink; node !== source; node = parent[node].node) {
    const { node: previous, edgeIndex } = parent[node];
    const edge = graph[previous][edgeIndex];
    edge.residual -= amount;
    graph[node][edge.reverse].residual += amount;
  }
  return amount;
}

function isReachable(graph, source) {
  const reached = new Set([source]);
  const queue = [source];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const node = queue[cursor];
    graph[node].forEach((edge) => {
      if (edge.residual > EPSILON && !reached.has(edge.to)) {
        reached.add(edge.to);
        queue.push(edge.to);
      }
    });
  }
  return reached;
}

function decomposeGuidance(graph, zoneNodes, sinkNodes, windowMinutes) {
  const remaining = new Map();
  graph.forEach((edges, from) => edges.forEach((edge) => {
    if (edge.metadata && edge.metadata.kind === "route") {
      remaining.set(edge, Math.max(0, edge.capacity - edge.residual));
    }
  }));
  const guidance = [];

  for (const [zone, startNode] of zoneNodes) {
    while (true) {
      const parent = Array(graph.length).fill(null);
      const queue = [startNode];
      parent[startNode] = { node: startNode, edge: null };
      let foundSink = null;

      for (let cursor = 0; cursor < queue.length && foundSink === null; cursor += 1) {
        const node = queue[cursor];
        if (sinkNodes.has(node)) {
          foundSink = node;
          break;
        }
        graph[node].forEach((edge) => {
          if (edge.metadata?.kind === "route"
            && (remaining.get(edge) || 0) > EPSILON
            && parent[edge.to] === null) {
            parent[edge.to] = { node, edge };
            queue.push(edge.to);
          }
        });
      }

      if (foundSink === null) break;
      let amount = Infinity;
      for (let node = foundSink; node !== startNode; node = parent[node].node) {
        amount = Math.min(amount, remaining.get(parent[node].edge) || 0);
      }
      if (!Number.isFinite(amount) || amount <= EPSILON) break;

      const routeNames = [];
      for (let node = foundSink; node !== startNode; node = parent[node].node) {
        const edge = parent[node].edge;
        remaining.set(edge, (remaining.get(edge) || 0) - amount);
        routeNames.unshift(edge.metadata.routeName);
      }
      const sinkLocation = graph[foundSink].sinkLocation;
      guidance.push({
        zone,
        locationName: sinkLocation,
        routeNames,
        peoplePerMinute: amount,
        peopleInWindow: amount * windowMinutes,
      });
    }
  }

  return guidance;
}

export function calculateMaxFlow({ zoneCounts, routes, evacuationLocations, windowMinutes = 10 }) {
  if (!Number.isFinite(windowMinutes) || windowMinutes <= 0) {
    throw new Error("The evacuation planning window must be greater than zero minutes.");
  }

  const validZones = (Array.isArray(zoneCounts) ? zoneCounts : [])
    .filter((zone) => nodeKey(zone.zone) && Number.isFinite(zone.count) && zone.count > 0);
  const validLocations = (Array.isArray(evacuationLocations) ? evacuationLocations : [])
    .filter((location) => location.active !== false && typeof location.id === "string");
  const locationById = new Map(validLocations.map((location) => [location.id, location]));
  const validRoutes = (Array.isArray(routes) ? routes : []).filter((route) =>
    Number.isFinite(route.capacityPerMinute)
    && route.capacityPerMinute > 0
    && nodeKey(route.fromNode)
    && (
      nodeKey(route.toNode)
      || (typeof route.evacuationLocationId === "string" && locationById.has(route.evacuationLocationId))
    ));

  const nodeNames = new Map();
  const sinkNames = new Map();
  const getNode = (key, label) => {
    nodeNames.set(key, label);
    return key;
  };
  validZones.forEach(({ zone }) => {
    const key = nodeKey(zone);
    getNode(key, zone.trim());
  });
  validRoutes.forEach((route) => {
    const from = nodeKey(route.fromNode);
    getNode(from, route.fromNode.trim());
    if (nodeKey(route.toNode)) getNode(nodeKey(route.toNode), route.toNode.trim());
    if (route.evacuationLocationId) {
      const location = locationById.get(route.evacuationLocationId);
      const sink = `@evacuation:${location.id}`;
      sinkNames.set(sink, location.name || "Evacuation location");
      getNode(sink, location.name || "Evacuation location");
    }
  });

  const sourceKey = "@flow-source";
  const sinkKey = "@flow-sink";
  const nodeKeys = [sourceKey, ...nodeNames.keys(), sinkKey];
  const nodeIndexes = new Map(nodeKeys.map((key, index) => [key, index]));
  const graph = Array.from({ length: nodeKeys.length }, () => []);
  const zoneNodes = new Map();
  const sinkNodes = new Set();
  let totalDemandPerMinute = 0;

  validZones.forEach(({ zone, count }) => {
    const key = nodeKey(zone);
    addEdge(
      graph,
      nodeIndexes.get(sourceKey),
      nodeIndexes.get(key),
      count / windowMinutes,
      { kind: "source", zone: zone.trim() },
    );
    zoneNodes.set(zone.trim(), nodeIndexes.get(key));
    totalDemandPerMinute += count / windowMinutes;
  });

  const routeEdges = [];
  validRoutes.forEach((route) => {
    const from = nodeIndexes.get(nodeKey(route.fromNode));
    const location = route.evacuationLocationId ? locationById.get(route.evacuationLocationId) : null;
    const toKey = location ? `@evacuation:${location.id}` : nodeKey(route.toNode);
    const to = nodeIndexes.get(toKey);
    const metadata = {
      kind: "route",
      routeName: route.name?.trim() || `${route.fromNode.trim()} → ${location?.name || route.toNode.trim()}`,
      capacityPerMinute: route.capacityPerMinute,
      fromNode: route.fromNode.trim(),
      toNode: location?.name || route.toNode.trim(),
      evacuationLocationId: location?.id || null,
    };
    routeEdges.push({ from, edge: addEdge(graph, from, to, route.capacityPerMinute, metadata) });
    if (route.bidirectional === true && !location) {
      routeEdges.push({
        from: to,
        edge: addEdge(graph, to, from, route.capacityPerMinute, {
          ...metadata,
          fromNode: metadata.toNode,
          toNode: metadata.fromNode,
        }),
      });
    }
  });

  sinkNames.forEach((name, key) => {
    const sinkNode = nodeIndexes.get(key);
    sinkNodes.add(sinkNode);
    graph[sinkNode].sinkLocation = name;
    addEdge(graph, sinkNode, nodeIndexes.get(sinkKey), totalDemandPerMinute, { kind: "sink" });
  });

  let totalFlowPerMinute = 0;
  while (true) {
    const flow = findAugmentingPath(graph, nodeIndexes.get(sourceKey), nodeIndexes.get(sinkKey));
    if (flow === null) break;
    totalFlowPerMinute += flow;
  }

  const reached = isReachable(graph, nodeIndexes.get(sourceKey));
  const bottlenecks = routeEdges
    .filter(({ from, edge }) => reached.has(from)
      && !reached.has(edge.to)
      && edge.metadata.capacityPerMinute > 0)
    .map(({ edge }) => ({
      routeName: edge.metadata.routeName,
      fromNode: edge.metadata.fromNode,
      toNode: edge.metadata.toNode,
      capacityPerMinute: edge.metadata.capacityPerMinute,
      flowPerMinute: Math.max(0, edge.capacity - edge.residual),
    }));

  const guidance = decomposeGuidance(graph, zoneNodes, sinkNodes, windowMinutes);
  const allocatedPerZone = new Map();
  guidance.forEach((item) => {
    allocatedPerZone.set(item.zone, (allocatedPerZone.get(item.zone) || 0) + item.peoplePerMinute);
  });
  const unservedZones = validZones
    .filter(({ zone, count }) => {
      const assigned = allocatedPerZone.get(zone.trim()) || 0;
      return assigned + EPSILON < count / windowMinutes;
    })
    .map(({ zone, count }) => ({
      zone,
      people: count,
      peoplePerMinute: count / windowMinutes,
      assignedPerMinute: allocatedPerZone.get(zone.trim()) || 0,
    }));

  return {
    totalPeople: validZones.reduce((sum, zone) => sum + zone.count, 0),
    totalDemandPerMinute,
    totalFlowPerMinute,
    totalFlowInWindow: totalFlowPerMinute * windowMinutes,
    windowMinutes,
    allDemandRouted: totalFlowPerMinute + EPSILON >= totalDemandPerMinute,
    bottlenecks,
    unservedZones,
    guidance,
    hasConfiguredRoutes: validRoutes.length > 0,
    sinkCapacityKnown: false,
  };
}
