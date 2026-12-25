from emoji import *
os.makedirs('ex',exist_ok=True)
a=make('mark',os.getcwd()+'/ex/dm',False,512,16); im=finish_alpha(a,512,exposure=1.1,sharp=0); im.crop(im.getbbox()).save('ex/divmark.png')
