import {CurvePath,LineCurve3,QuadraticBezierCurve3,Vector3} from 'three';

// Cross each partition perpendicular to the opening, easing into the turns.
export function passage(start,end) {
  if(Math.max(start.y,end.y)>2.4) return null;
  const zone=p=>p.x<4.6?0:p.z>3.46?1:2;
  const a=zone(start), b=zone(end);
  if(a===b) return null;
  const doors=[];
  if(Math.min(a,b)===0) doors.push([4.04,4.94],[5.10,4.94]);
  if(Math.max(a,b)===2) doors.push([6.34,4.06],[6.34,2.94]);
  if(a>b) doors.reverse();
  const points=doors.map(([x,z],i)=>new Vector3(x,start.y+(end.y-start.y)*(i+1)/(doors.length+1),z));
  const path=new CurvePath();
  let from=start;
  for(let i=0;i<points.length;i++){
    const p=points[i], next=points[i+1] || end;
    const before=p.clone().lerp(from,Math.min(.4,.27/p.distanceTo(from)));
    const after=p.clone().lerp(next,Math.min(.4,.27/p.distanceTo(next)));
    path.add(new LineCurve3(from,before));
    path.add(new QuadraticBezierCurve3(before,p,after));
    from=after;
  }
  path.add(new LineCurve3(from,end));
  return path;
}
