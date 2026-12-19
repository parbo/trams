"""Original driver's compartment, in metres relative to the driver's eye."""
from math import sin, cos, tau
from model_parts import Part, create_materials


def cab():
    create_materials(dict(shell='294353',ledge='415765',gasket='131e26',
                          ivory='ccc8b7',grip='edbd39',switch='d24a39',
                          seat='23536d',aluminium='829297',screen='203039'))
    room=Part('Cab')
    box,rod=room.box,room.rod
    # Forward is Blender +Y, exported as glTF -Z.
    box('gasket',0,.15,-1.47,2.52,2.18,.08)
    box('ivory',0,.12,.69,2.53,2.22,.11,.08)
    box('shell',0,1.04,.595,2.37,.22,.21,.07)
    box('gasket',0,1.025,.492,2.22,.095,.03)
    box('ledge',0,1.04,-.56,2.28,.19,.085,.025)
    box('shell',0,1.085,-1.01,2.4,.15,.86,.06)
    for side in (-1,1):
        x=side*1.22
        box('shell',x,.13,-1.045,.085,2.1,.84)
        box('gasket',x,.12,-.605,.09,2.06,.08)
        box('ivory',x,.13,.56,.095,2.08,.16)
        for y in [-.76,.81]:
            box('ledge',x,y,-.04,.079,.068,1.22,.013)
        box('gasket',side*1.088,1.06,-.02,.108,.13,1.17,.028,-.116)
        box('shell',side*1.087,1.025,-.02,.071,.11,1.17,.02,-.116)
        rod('gasket',(side*1.074,1.103,-.515),(side*.958,1.017,.43),.013)
        rod('gasket',(side*1.06,1.081,-.528),(side*.944,1.045,-.474),.024)
        box('ledge',side*.88,.913,.58,.24,.055,.069,.009)
        for i in range(7):
            box('gasket',side*.88+(i-3)*.026,.883,.58,.01,.01,.044)
        # Recessed switch banks over the side consoles.
        box('shell',side*.88,.668,-.763,.55,.69,.36,.065)
        box('ledge',side*.88,.65,-.575,.56,.7,.038,.06)
        for row in range(2):
            for i in range(4):
                u=side*(.705+i*.102)
                v=.55+row*.116
                rod('gasket',(u,v,-.558),(u,v,-.538),.035,16)
                color=['ivory','aluminium','grip','switch'][(i+row)%4]
                rod(color,(u,v,-.538),(u,v,-.516),.025,16)
        for i in range(10):
            box('screen',side*(.741+i*.032),.866,-.553,.014,.134,.009)
    # Rear partition with an inset door and a glazed upper panel.
    box('ivory',0,-.925,-.41,2.48,.08,2.11)
    box('shell',.43,-.87,-.415,.86,.053,2.02,.022)
    box('gasket',.43,-.832,-.026,.733,.03,.99,.016)
    box('screen',.43,-.809,-.026,.693,.022,.94)
    box('aluminium',.151,-.793,-.61,.167,.05,.028,.012)
    for y in [.26,-.76]:
        rod('grip',(1.133,y,-1.4),(1.133,y,.51),.019,12)
    box('seat',0,-.44,-.426,.545,.134,.986,.06,-.07)
    box('seat',0,-.462,.115,.39,.148,.22,.051)
    box('seat',0,-.15,-.917,.57,.574,.14,.059)
    box('shell',0,.702,-.988,1.23,.632,.846,.084)
    box('ledge',0,.71,-.622,1.36,.605,.08,.048)
    # Sloped instrument binnacle. Its front carries a live canvas in Three.js.
    for w,h,off,color in [(1.112,.295,.026,'gasket'),(1.15,.332,.065,'shell')]:
        corners=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]
        room.solid(*[[(x,.69+v*sin(.58)+d*cos(.58),-.49+v*cos(.58)-d*sin(.58))
                      for x,v in corners] for d in [off+.09,off]],color)
    for side in [-1,1]:
        box('gasket',side*.52,.49,-.575,.15,.23,.028,.018)
        for i in range(5):
            box('aluminium',side*.52,.423+i*.03,-.558,.114,.009,.008)
    box('gasket',-.725,.415,-.545,.112,.29,.03,.02)
    box('aluminium',-.725,.415,-.527,.024,.274,.007)
    room.finish()
    handle=Part('TractionHandle')
    handle.rod('aluminium',(0,0,0),(0,0,.165),.017,12)
    handle.rod('gasket',(-.075,0,.168),(.075,0,.168),.034,16)
    handle.rod('grip',(.075,0,.168),(.086,0,.168),.028,16)
    handle.finish()
