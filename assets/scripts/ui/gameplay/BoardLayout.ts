/** Shared geometry for drawing, touch conversion and fitting variable-size boards. */
export const BOARD_CELL_SIZE = 100;
// Selected art reaches 130px, with up to 6px sway and 4 degrees of rotation.
export const BOARD_EDGE_PADDING = 26;
export interface BoardShape { rows:number; cols:number; }
export interface BoardArea { left:number; right:number; bottom:number; top:number; }

export function boardDimensions(shape:BoardShape):{width:number;height:number} {
    return {width:shape.cols*BOARD_CELL_SIZE,height:shape.rows*BOARD_CELL_SIZE};
}
export function boardCellPosition(shape:BoardShape,row:number,col:number):{x:number;y:number} {
    return {x:(col+.5-shape.cols/2)*BOARD_CELL_SIZE,y:(row+.5-shape.rows/2)*BOARD_CELL_SIZE};
}
export function boardCellAtPoint(shape:BoardShape,x:number,y:number):{row:number;col:number}|null {
    const col=Math.floor(x/BOARD_CELL_SIZE+shape.cols/2),row=Math.floor(y/BOARD_CELL_SIZE+shape.rows/2);
    return row>=0&&row<shape.rows&&col>=0&&col<shape.cols?{row,col}:null;
}

/** The authored anchor is a preferred center and size cap; surrounding UI is a hard boundary. */
export function fitBoard(shape:BoardShape,area:BoardArea,preferred:{x:number;y:number;width:number;height:number}) {
    const size=boardDimensions(shape),width=size.width+BOARD_EDGE_PADDING*2,height=size.height+BOARD_EDGE_PADDING*2;
    const scale=Math.min(preferred.width/width,preferred.height/height,(area.right-area.left)/width,(area.top-area.bottom)/height);
    const halfWidth=width*scale/2,halfHeight=height*scale/2;
    const x=Math.max(area.left+halfWidth,Math.min(area.right-halfWidth,preferred.x));
    const y=Math.max(area.bottom+halfHeight,Math.min(area.top-halfHeight,preferred.y));
    return {x,y,scale,width:size.width,height:size.height};
}
