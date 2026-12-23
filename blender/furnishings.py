"""Furniture in the bedroom build's east, south, height coordinates."""
for key,c in [('Boucle','dfc5a4'),('Suede','ab8b6c'),('Cotton','fff6e7'),('Knit','b79573')]:
    mat(key,c,.88,img='linen-drape',bump=.0018).inputs['Sheen Weight'].default_value=.27
mat('Rug','fffaf4',.89,img='Rug',bump=.0012)
section='Bed'
room(2.58,2.26,.011,3.36,3.45,.018,'Rug',.006)
def cushion(x,y,z,w,h,d,key,tilt=0,seat=False):
    for side in [-1,1]:
        def panel(u,v):
            a,b=u*2-1,v*2-1
            i,j=max(0,1-a*a),max(0,1-b*b)
            bulge=(i*j)**.49
            crease=(sin(a*28+4*b)*exp(-j*6)+cos(b*21+a*3)*exp(-i*6))*.011
            X=x+b*h*.125+side*(d*bulge+crease*bulge)+a*.024
            Y=y+a*w*(.46+.04*b*b)+tilt*b
            Z=z+b*h*(.46+.04*a*a)-tilt*a+.01*cos(6*a)*b
            return (Y,.31-X,Z) if seat else (X,Y,Z)
        grid(key,26,18,panel,lambda u,v:(u,v),side<0)
section='WindowPillows'
cushion(0,1.17,.822,.585,.526,.105,'Suede',.039,True)
cushion(-.111,1.36,.764,.43,.394,.091,'Cotton',-.024,True)
