package com.example.smartdrill.routing;

import org.junit.Assert;
import org.junit.Test;

public class GementizaMaxFlowTest {

    @Test
    public void testEdmondsKarpMaxFlowAlgorithm() {
        MaxFlow.FlowGraph graph = new MaxFlow.FlowGraph(4);
        graph.setNodeName(0, "Academic Building");
        graph.setNodeName(1, "North Pathway");
        graph.setNodeName(2, "East Pathway");
        graph.setNodeName(3, "DNSC Evacuation Area");

        // Edge capacities
        graph.addEdge(0, 1, 100, "Road-1");
        graph.addEdge(0, 2, 150, "Road-2");
        graph.addEdge(1, 3, 100, "Road-3");
        graph.addEdge(2, 3, 150, "Road-4");

        MaxFlow maxFlow = new MaxFlow(graph);
        maxFlow.computeMaxFlow(0, 3);

        // Maximum evacuee flow should be 250
        Assert.assertEquals(250, maxFlow.getMaxFlow());
        Assert.assertFalse(maxFlow.getSteps().isEmpty());
        Assert.assertTrue(maxFlow.verifyFlow(0, 3));
    }
}
