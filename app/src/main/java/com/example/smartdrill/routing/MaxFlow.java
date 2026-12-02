package com.example.smartdrill.routing;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Queue;

/**
 * MAX-FLOW using the EDMONDS-KARP method (Ford-Fulkerson with Breadth-First Search).
 * Author: Gementiza & SmartDrill Engineering Team
 *
 *   repeat:
 *     1. BFS finds the SHORTEST source->sink path (fewest pathways) in the RESIDUAL graph
 *        (only edges whose residual capacity is > 0 may be used)
 *     2. bottleneck = smallest residual capacity on that path
 *     3. push 'bottleneck' units: forward edges lose capacity, reverse edges gain it
 *     4. add bottleneck to total flow
 *   until no path exists or the required number of people has been sent.
 *
 * Time complexity: O(V * E^2)
 */
public class MaxFlow {
    private static final int INF = Integer.MAX_VALUE / 2;

    public static class FlowEdge {
        public int from;
        public int to;
        public int capacity;
        public int originalCapacity;
        public int reverseIndex;
        public String pathwayId;
        public boolean blocked;

        public FlowEdge(int from, int to, int capacity, int reverseIndex, String pathwayId) {
            this.from = from;
            this.to = to;
            this.capacity = capacity;
            this.originalCapacity = capacity;
            this.reverseIndex = reverseIndex;
            this.pathwayId = pathwayId;
            this.blocked = false;
        }

        public int getFlow() {
            return originalCapacity - capacity;
        }
    }

    public static class FlowGraph {
        private final int vertexCount;
        private final List<List<FlowEdge>> adj;
        private final String[] nodeNames;

        public FlowGraph(int vertexCount) {
            this.vertexCount = vertexCount;
            this.adj = new ArrayList<>();
            this.nodeNames = new String[vertexCount];
            for (int i = 0; i < vertexCount; i++) {
                adj.add(new ArrayList<>());
                nodeNames[i] = "Node " + i;
            }
        }

        public void setNodeName(int id, String name) {
            if (id >= 0 && id < vertexCount) {
                nodeNames[id] = name;
            }
        }

        public int getVertexCount() {
            return vertexCount;
        }

        public String getNodeName(int id) {
            return (id >= 0 && id < vertexCount) ? nodeNames[id] : "Node " + id;
        }

        public List<FlowEdge> getNeighbors(int u) {
            return adj.get(u);
        }

        public void addEdge(int u, int v, int capacity, String pathwayId) {
            int uIndex = adj.get(u).size();
            int vIndex = adj.get(v).size();

            FlowEdge forward = new FlowEdge(u, v, capacity, vIndex, pathwayId);
            FlowEdge reverse = new FlowEdge(v, u, 0, uIndex, pathwayId + "-rev");

            adj.get(u).add(forward);
            adj.get(v).add(reverse);
        }

        public List<FlowEdge> getForwardEdges() {
            List<FlowEdge> forward = new ArrayList<>();
            for (List<FlowEdge> list : adj) {
                for (FlowEdge e : list) {
                    if (e.originalCapacity > 0) {
                        forward.add(e);
                    }
                }
            }
            return forward;
        }

        public void resetAllFlows() {
            for (List<FlowEdge> list : adj) {
                for (FlowEdge e : list) {
                    e.capacity = e.originalCapacity;
                }
            }
        }
    }

    /** One augmentation - saved so the algorithm can be traced step by step in the presentation. */
    public static class AugmentingStep {
        public final int stepNumber;
        public final List<Integer> pathNodes;
        public final int amount;       // people pushed in this step

        public AugmentingStep(int stepNumber, List<Integer> pathNodes, int amount) {
            this.stepNumber = stepNumber;
            this.pathNodes = pathNodes;
            this.amount = amount;
        }
    }

    private final FlowGraph graph;
    private final int n;
    private final int[] prevNode;   // prevNode[v] = vertex before v on the BFS path (-1 = not reached)
    private final int[] prevEdge;   // prevEdge[v] = index (in prevNode's list) of the edge used
    private int maxFlow;
    private boolean verbose;
    private final List<AugmentingStep> steps = new ArrayList<>();
    private final List<String> validationMessages = new ArrayList<>();

    public MaxFlow(FlowGraph graph) {
        this.graph = graph;
        this.n = graph.getVertexCount();
        this.prevNode = new int[n];
        this.prevEdge = new int[n];
    }

    public void setVerbose(boolean verbose) { this.verbose = verbose; }
    public int getMaxFlow() { return maxFlow; }
    public List<AugmentingStep> getSteps() { return steps; }
    public List<String> getValidationMessages() { return validationMessages; }

    /** @return true if the sink can be reached through edges that still have capacity. */
    public boolean bfs(int source, int sink) {
        Arrays.fill(prevNode, -1);
        Arrays.fill(prevEdge, -1);
        boolean[] visited = new boolean[n];
        Queue<Integer> queue = new ArrayDeque<>();

        visited[source] = true;
        queue.add(source);

        while (!queue.isEmpty()) {
            int u = queue.poll();
            if (u == sink) break;
            List<FlowEdge> edges = graph.getNeighbors(u);
            for (int i = 0; i < edges.size(); i++) {
                FlowEdge e = edges.get(i);
                if (e.capacity > 0 && !visited[e.to]) {
                    visited[e.to] = true;
                    prevNode[e.to] = u;
                    prevEdge[e.to] = i;
                    queue.add(e.to);
                }
            }
        }
        return visited[sink];
    }

    /** Rebuild the vertex list of the path found by BFS (source ... sink). */
    private List<Integer> buildPath(int source, int sink) {
        List<Integer> path = new ArrayList<>();
        int v = sink;
        int guard = 0;
        while (v != -1) {
            path.add(v);
            if (v == source) break;
            v = prevNode[v];
            if (++guard > n) throw new IllegalStateException("Path reconstruction loop");
        }
        Collections.reverse(path);
        return path;
    }

    /** Smallest residual capacity along the path, never more than 'limit' (people still to send). */
    public int findBottleneck(int source, int sink, int limit) {
        int bottleneck = limit;
        int v = sink;
        int guard = 0;
        while (v != source) {
            FlowEdge e = graph.getNeighbors(prevNode[v]).get(prevEdge[v]);
            bottleneck = Math.min(bottleneck, e.capacity);
            v = prevNode[v];
            if (++guard > n) throw new IllegalStateException("Bottleneck loop");
        }
        return bottleneck;
    }

    /** Push 'amount' units along the path: forward capacity DOWN, reverse capacity UP. */
    private void updateResidualCapacities(int source, int sink, int amount) {
        int v = sink;
        while (v != source) {
            int u = prevNode[v];
            FlowEdge e = graph.getNeighbors(u).get(prevEdge[v]);
            FlowEdge rev = graph.getNeighbors(e.to).get(e.reverseIndex);
            e.capacity -= amount;
            rev.capacity += amount;
            v = u;
        }
    }

    /**
     * Sends up to requiredFlow people from source to sink.
     * Result: getMaxFlow() = number of people that could be routed.
     */
    public void compute(int source, int sink, int requiredFlow) {
        if (source < 0 || source >= n || sink < 0 || sink >= n || source == sink)
            throw new IllegalArgumentException("Invalid source/sink");
        graph.resetAllFlows();
        maxFlow = 0;
        steps.clear();

        int stepNo = 0;
        while (maxFlow < requiredFlow) {
            if (!bfs(source, sink)) break;
            int bottleneck = findBottleneck(source, sink, requiredFlow - maxFlow);
            if (bottleneck <= 0) break;

            List<Integer> path = buildPath(source, sink);
            updateResidualCapacities(source, sink, bottleneck);
            maxFlow += bottleneck;
            stepNo++;
            steps.add(new AugmentingStep(stepNo, path, bottleneck));
        }
    }

    /** Convenience: maximum possible flow (no limit on people). */
    public void computeMaxFlow(int source, int sink) {
        compute(source, sink, INF);
    }

    /** Checks capacity limits, flow conservation and no flow on blocked pathways. */
    public boolean verifyFlow(int source, int sink) {
        validationMessages.clear();
        boolean ok = true;
        int[] net = new int[n];

        for (FlowEdge e : graph.getForwardEdges()) {
            int f = e.getFlow();
            if (f < 0 || f > e.originalCapacity) {
                validationMessages.add("Capacity violated on " + e.pathwayId);
                ok = false;
            }
            if (e.blocked && f != 0) {
                validationMessages.add("Flow on BLOCKED pathway " + e.pathwayId);
                ok = false;
            }
            net[e.from] += f;
            net[e.to] -= f;
        }
        for (int v = 0; v < n; v++) {
            if (v != source && v != sink && net[v] != 0) {
                validationMessages.add("Flow not conserved at " + graph.getNodeName(v));
                ok = false;
            }
        }
        if (net[source] != maxFlow || -net[sink] != maxFlow) {
            validationMessages.add("Source/sink flow mismatch");
            ok = false;
        }
        if (ok) validationMessages.add("All checks passed (capacities, conservation, blocked pathways)");
        return ok;
    }
}
