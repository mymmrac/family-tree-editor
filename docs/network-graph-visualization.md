# Network Graph Visualization

## Goal

Display people and their explicitly recorded relationships as an interactive network graph.

Unlike a traditional family tree, a network graph does not enforce a hierarchy. A person can have any number of connections, and relationships can be directed, symmetric, historical, or overlapping.

## Nodes

Each person is represented by one node.

- Use the person's stable ID as the node ID.
- Display a photo when available; otherwise display initials.
- Show the person's display name as the primary label.
- Optionally show birth and death years.
- Selecting a node opens the person's details.
- Visually distinguish selected, focused, and filtered-out nodes.
- Store node positions in visualization settings, not in person records.

## Edges

Each explicitly recorded relationship is represented by an edge.

- Use the relationship's stable ID as the edge ID.
- Allow multiple edges between the same two people.
- Directed relationships (parent, guardian) use arrows.
- Symmetric relationships (spouse, partner, sibling) do not use arrows.
- Use one stable, high-contrast color per relationship type; all instances of the same type share a color. Keep biological parent, spouse, and sibling colors clearly distinct. Colors come from `--color-edge-<type>` tokens (see `app/assets/css/main.css`) so light and dark themes can tune them; never hardcode edge colors in components.
- Display relationship type on hover, keyboard focus, or selection.
- In the horizontal family-tree layout, selecting a shared parent path highlights the parent pair's paths to all shared children. Selecting an individual child branch highlights only that child's parent relationships and branch.
- Use different line styles or icons in addition to colors.

Never infer relationships from other relationships:
- Having a child together does not imply marriage.
- Sharing a partner does not imply a sibling relationship.
- Having a common parent does not automatically create a sibling relationship.

## Layout

Use a force-directed layout by default.

- Keep connected people relatively close.
- Minimize node overlap and edge crossings.
- Select edge connection points from the four sides of each node based on the current layout, preferring clear paths and fewer crossings.
- In horizontal family-tree layouts, distribute cross-generation edges across available gap lanes; route edges that skip generations outside the node columns. When children share the same two biological parents, join the parent lines once, draw one shared trunk in a lane reserved for that parent pair, and branch from a shared split point to each child, while keeping all relationship records. Allocate vertical space by family branch and displayed node-label height, keep recorded partners adjacent within compact household groups, and leave gaps between unrelated branches. Give each cross-generation relationship its own route lane. Connect partner cards from facing top and bottom sides; use direct orthogonal paths for other relationships.
- In vertical family-tree layouts, show the whole tree up to 50 people. For larger trees, show a focused branch with up to two ancestor and descendant generations, arrange partners beside each other, and reveal another person's branch from its branch control. Opening an ancestor branch follows that person's ancestors and leaves their partner's separate ancestry collapsed.
- In vertical family-tree layouts, show partner links and one parent-child path per child. Start a child's path at the midpoint of the partnered parents' connector when available; omit separate sibling and non-tree relationship lines.
- Avoid continuously moving nodes after the layout settles.
- Preserve manually adjusted node positions.
- Place newly created nodes near their connected people.
- Provide an explicit action to rearrange the graph.
- Provide an action to fit the entire graph into the viewport.
- For large graphs, initially display a focused subset instead of every person.

## Navigation

Support:

- Zooming and panning.
- Searching for people.
- Selecting a person as the graph focus.
- Showing direct connections.
- Expanding the graph by a configurable number of relationship hops.
- Filtering by relationship type. Filters start with only biological parent and spouse edges enabled; the user's choices are remembered per tree, and a show more/less control collapses the filter list to the enabled types. On phone-sized screens the whole filter panel is collapsed behind a toggle pill above the graph and opens as an overlay.
- Showing or hiding isolated people.

A hop means traversing one edge. It does not necessarily represent one generation.

Filtering must only affect visualization, never the underlying data.

## Editing

- Selecting a node opens person details and available actions.
- Creating a relationship requires an explicit relationship type and endpoints.
- Dragging between nodes can initiate relationship creation, but the user must confirm its type and direction.
- All edits must update the shared family-tree data model.
- Removing a node from the current visualization must be separate from deleting the person record.

## Vue Flow Implementation

- Map each person to a Vue Flow node.
- Map each relationship record to a Vue Flow edge.
- Use person IDs as node IDs.
- Use relationship IDs as edge IDs.
- Keep relationship styling in a centralized registry.
- Keep Vue Flow-specific objects out of the canonical domain model.
- Store graph positions, zoom, and other visualization preferences separately from people and relationships.

## Acceptance Criteria

- Multiple parents, partners, siblings, and relationship types are supported.
- Multiple relationships between the same people are supported.
- Directed relationships render with correct direction.
- Symmetric relationships render without directional arrows.
- Filtering and graph expansion never modify source data.
- Manually adjusted positions survive ordinary graph updates.
- The graph never invents relationships absent from the underlying data.
