package hackerrank.algorithms.sorting;

import java.util.Scanner;

class InsertionSortPartOne {

  private static void insertIntoSorted(int[] ar) {
    int n = ar.length;
    int insert = ar[n - 1];

    // Shift every larger element one step right, printing after each shift
    int x = n - 1;
    while (x > 0 && ar[x - 1] > insert) {
      ar[x] = ar[x - 1];
      printArray(ar);
      x--;
    }

    // x is now the correct position for the element
    ar[x] = insert;
    printArray(ar);
  }


  /* Tail starts here */
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    int s = in.nextInt();
    int[] ar = new int[s];
    for (int i = 0; i < s; i++) {
      ar[i] = in.nextInt();
    }
    insertIntoSorted(ar);
  }


  private static void printArray(int[] ar) {
    for (int n : ar) {
      System.out.print(n + " ");
    }
    System.out.println();
  }


}

