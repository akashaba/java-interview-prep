package util;

import java.util.*;

public class MinimumSpanningTree {

  public List<GraphEdge> primMST(WeightedGraph graph) {
    List<GraphEdge>[] vertices = graph.getVertices();

    boolean[] inMST = new boolean[vertices.length];
    PriorityQueue<GraphEdge> priorityQueue =
        new PriorityQueue<>(Comparator.comparingInt(GraphEdge::getWeight));

    List<GraphEdge> mstEdges = new ArrayList<>();

    // Start from vertex 0
    int startVertex = 0;
    inMST[startVertex] = true;

    // Add all edges from the start vertex to the priority queue
    priorityQueue.addAll(vertices[startVertex]);

    while (!priorityQueue.isEmpty()) {
      GraphEdge currentEdge = priorityQueue.poll();

      int destination = currentEdge.getDestination();

      // Skip if the destination is already in the MST
      if (inMST[destination]) continue;

      // Else add the current edge to the MST
      mstEdges.add(currentEdge);
      inMST[destination] = true;

      // Add all edges from the destination to the priority queue
      priorityQueue.addAll(vertices[destination]);
    }

    return mstEdges;
  }

  // Find the minimum spanning tree using Kruskal's algorithm
  public List<GraphEdge> kruskalMST(WeightedGraph graph) {
    List<GraphEdge>[] vertices = graph.getVertices();

    // Create a priority queue to store all the edges
    PriorityQueue<GraphEdge> priorityQueue =
        new PriorityQueue<>(Comparator.comparingInt(GraphEdge::getWeight));

    // Add all the edges to the priority queue
    for (List<GraphEdge> edges : vertices)
      priorityQueue.addAll(edges);

    // Create a list to store the MST edges
    List<GraphEdge> mstEdges = new ArrayList<>();

    // Union-Find: parent[v] leads to the representative of v's component
    int[] parent = new int[vertices.length];
    for (int i = 0; i < parent.length; i++)
      parent[i] = i;

    // Keep polling the edges until the tree has V - 1 edges
    while (!priorityQueue.isEmpty() && mstEdges.size() < vertices.length - 1) {
      GraphEdge currentEdge = priorityQueue.poll();

      int sourceRoot = findRoot(parent, currentEdge.getSource());
      int destinationRoot = findRoot(parent, currentEdge.getDestination());

      // Skip if both ends are already in the same component (the edge would form a cycle)
      if (sourceRoot == destinationRoot)
        continue;

      // Else add the current edge to the MST and merge the two components
      mstEdges.add(currentEdge);
      parent[sourceRoot] = destinationRoot;
    }

    // Print the MST edges
    System.out.println("Minimum Spanning Tree Edges:");
    for (GraphEdge edge : mstEdges)
      System.out.println(edge.getSource() + " - " + edge.getDestination() + " : " + edge.getWeight());

    return mstEdges;
  }

  // Follow parent links to the component's representative, compressing the path on the way
  private int findRoot(int[] parent, int vertex) {
    while (parent[vertex] != vertex) {
      parent[vertex] = parent[parent[vertex]];
      vertex = parent[vertex];
    }
    return vertex;
  }


}
